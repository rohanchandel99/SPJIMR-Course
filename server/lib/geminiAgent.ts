import { GoogleGenAI } from '@google/genai';
import type { AgentPlanRequest, AgentPlanResponse } from './types.ts';

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const agentTools = [
  {
    type: 'function' as const,
    name: 'evaluate_commute_tradeoffs',
    description: 'Scores all candidate commute routes against the user priority (cheapest, fastest, reliable, comfortable, balanced), max budget, and weather/traffic reliability.',
    parameters: {
      type: 'object',
      properties: {
        priority: {
          type: 'string',
          description: 'Optimization priority chosen by the traveler.',
        },
        maxBudgetInr: {
          type: 'number',
          description: 'Maximum acceptable total fare in INR.',
        },
      },
      required: ['priority', 'maxBudgetInr'],
    },
  },
  {
    type: 'function' as const,
    name: 'check_buffer_safety',
    description: 'Checks whether the calculated departure time includes enough traffic, weather, and historical weekday contingency buffer to arrive on time.',
    parameters: {
      type: 'object',
      properties: {
        historicalAdjustmentMin: {
          type: 'number',
          description: 'Extra minutes learned from prior commutes on this weekday.',
        },
      },
      required: ['historicalAdjustmentMin'],
    },
  },
];

function scoreRoutesDeterministic(req: AgentPlanRequest) {
  const scored = req.routesSummary.map((r) => {
    const withinBudget = r.fareInr <= req.maxBudgetInr;
    let score = 100;
    if (req.priority === 'cheapest') {
      score = 100 - r.fareInr * 0.18 + r.reliabilityPct * 0.25 - r.totalDurationMin * 0.2;
    } else if (req.priority === 'fastest') {
      score = 100 - r.totalDurationMin * 0.9 + r.reliabilityPct * 0.35 - r.fareInr * 0.03;
    } else if (req.priority === 'reliable') {
      score = r.reliabilityPct * 1.15 - r.transfers * 5 - r.totalDurationMin * 0.25;
    } else if (req.priority === 'comfortable') {
      score = 100 - r.transfers * 16 - (r.modeSummary.toLowerCase().includes('bus') ? 18 : 0) - r.totalDurationMin * 0.3 + r.reliabilityPct * 0.25;
    } else {
      score = r.reliabilityPct * 0.55 - r.totalDurationMin * 0.45 - r.fareInr * 0.08 - r.transfers * 4;
    }
    if (!withinBudget) score -= 22;
    return { id: r.id, name: r.name, score: Math.round(score * 10) / 10, withinBudget, fareInr: r.fareInr, durationMin: r.totalDurationMin };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export async function runCommuteAgent(req: AgentPlanRequest): Promise<AgentPlanResponse> {
  const ai = getGeminiClient();
  const generatedAtIso = new Date().toISOString();

  if (!ai) {
    return {
      recommendedRouteId: null,
      headline: 'Gemini reasoning key not configured',
      reasoning: 'Add GEMINI_API_KEY in your environment settings to enable live AI multi-route reasoning. Deterministic route ranking is still active.',
      proactiveTips: [
        'Use the Route Comparison table to inspect duration, fare, weather impact, and reliability side by side.',
        'Set a 3-hour advance notification to review traffic and rain alerts before departure.',
      ],
      toolCallsUsed: [],
      modelUsed: 'none',
      generatedAtIso,
      status: 'unavailable',
      error: 'GEMINI_API_KEY is missing on the server.',
    };
  }

  const systemInstruction = `You are Pathwise, a precise personal commute planning agent for Indian and global urban commuters.
You NEVER fabricate live bookings, driver details, or ticket confirmations.
Always be concise, practical, and explicit about why the recommended route beats the alternatives given the user's priority, budget, weather, traffic, and historical weekday buffer.
Call the provided tools first to inspect exact trade-offs and buffer safety, then reply with a crisp JSON object matching:
{"recommendedRouteId": string, "headline": string (max 12 words), "reasoning": string (2-3 plain sentences citing concrete durations, fares in ₹, weather/traffic, and transfers), "proactiveTips": string[] (2-3 actionable tips)}.
Do not use markdown code fences around the JSON.`;

  const prompt = `Evaluate this commute plan:
Origin: ${req.originName}
Destination: ${req.destinationName}
Date: ${req.journeyDate} | Required arrival: ${req.requiredArrivalTime} (${req.timezone})
Priority: ${req.priority} | Max budget: ₹${req.maxBudgetInr}
Preferred modes: ${req.preferredModes.join(', ')}
Weather: ${req.weatherSummary}
Historical weekday adjustment: +${req.historicalAdjustmentMin} min
${req.disruptionNote ? `Active disruption alert: ${req.disruptionNote}` : ''}
Candidate routes:
${req.routesSummary.map((r) => `- id=${r.id} | ${r.name} (${r.modeSummary}) | depart ${r.departureTime} -> arrive ${r.arrivalTime} | ${r.totalDurationMin} min | ₹${r.fareInr} | reliability ${r.reliabilityPct}% | transfers ${r.transfers} | traffic: ${r.trafficCondition} | weather: ${r.weatherImpact}`).join('\n')}`;

  try {
    const toolCallsUsed: string[] = [];
    const turn1 = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: systemInstruction,
      tools: agentTools,
      generation_config: { thinking_level: 'low' },
    });

    const fnCalls = (turn1.steps ?? []).filter(
      (s): s is Extract<typeof s, { type: 'function_call' }> => s.type === 'function_call'
    );

    let finalText = turn1.output_text?.trim() ?? '';

    if (fnCalls.length > 0) {
      const scored = scoreRoutesDeterministic(req);
      const resultSteps = fnCalls.map((call) => {
        toolCallsUsed.push(call.name);
        if (call.name === 'evaluate_commute_tradeoffs') {
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({
              rankedRoutes: scored,
              topRouteId: scored[0]?.id ?? null,
              budgetFilter: `<= INR ${req.maxBudgetInr}`,
            }),
          };
        }
        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({
            historicalAdjustmentMin: req.historicalAdjustmentMin,
            bufferAssessment: req.historicalAdjustmentMin >= 10
              ? 'Elevated historical congestion detected; keep extra departure cushion.'
              : 'Historical buffer within normal urban variance.',
            disruptionActive: Boolean(req.disruptionNote),
          }),
        };
      });

      const turn2 = await ai.interactions.create({
        model: 'gemini-helium',
        previous_interaction_id: turn1.id,
        input: resultSteps,
        system_instruction: systemInstruction,
        tools: agentTools,
        generation_config: { thinking_level: 'low' },
      });
      finalText = turn2.output_text?.trim() ?? finalText;
    }

    // Parse structured JSON response cleanly
    const cleaned = finalText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as {
        recommendedRouteId?: string;
        headline?: string;
        reasoning?: string;
        proactiveTips?: string[];
      };
      return {
        recommendedRouteId: parsed.recommendedRouteId ?? req.routesSummary[0]?.id ?? null,
        headline: parsed.headline || 'Recommended commute analyzed',
        reasoning: parsed.reasoning || cleaned,
        proactiveTips: Array.isArray(parsed.proactiveTips) ? parsed.proactiveTips.slice(0, 3) : [],
        toolCallsUsed,
        modelUsed: 'gemini-helium',
        generatedAtIso,
        status: 'ok',
      };
    }

    return {
      recommendedRouteId: req.routesSummary[0]?.id ?? null,
      headline: 'Route analysis complete',
      reasoning: finalText || 'Evaluated available commute modes against your schedule and conditions.',
      proactiveTips: [],
      toolCallsUsed,
      modelUsed: 'gemini-helium',
      generatedAtIso,
      status: 'ok',
    };
  } catch (err) {
    return {
      recommendedRouteId: null,
      headline: 'AI analysis temporarily unavailable',
      reasoning: err instanceof Error ? err.message : 'Unable to reach Gemini right now.',
      proactiveTips: [],
      toolCallsUsed: [],
      modelUsed: 'gemini-helium',
      generatedAtIso,
      status: 'unavailable',
      error: err instanceof Error ? err.message : 'Gemini request failed',
    };
  }
}

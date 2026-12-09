import { calculateStressScenarios } from "../lib/advanced-model.mjs";

function response(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export async function onRequestPost({ request }) {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return response({ error: "Send the approved numeric profile as JSON." }, 415);
  }

  const body = await request.text();
  if (body.length > 2048) return response({ error: "The profile request is too large." }, 413);

  let profile;
  try {
    profile = JSON.parse(body);
  } catch {
    return response({ error: "The profile request is not valid JSON." }, 400);
  }

  if (!profile || typeof profile !== "object" || Array.isArray(profile) || profile.approval !== true) {
    return response({ error: "Explicit approval is required for server processing." }, 403);
  }
  const numericProfile = { ...profile };
  delete numericProfile.approval;

  try {
    return response({ scenarios: calculateStressScenarios(numericProfile) }, 200);
  } catch (error) {
    if (error instanceof RangeError) return response({ error: error.message }, 400);
    throw error;
  }
}

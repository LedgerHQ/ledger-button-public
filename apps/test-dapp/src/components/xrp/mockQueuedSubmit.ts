"use client";

type RippledSubmitResult = Record<string, unknown> & {
  engine_result?: string;
};

function isSubmitRequest(input: RequestInfo | URL, init?: RequestInit) {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;
  if (!url.endsWith("/broadcast") || init?.method?.toUpperCase() !== "POST") {
    return false;
  }
  try {
    return JSON.parse(String(init.body)).rpc?.method === "submit";
  } catch {
    return false;
  }
}

// The transaction is still sent: only the node's `submit` answer is rewritten.
export async function withQueuedSubmit<T>(
  action: () => Promise<T>,
  onMocked: (realResult: string | undefined) => void,
): Promise<T> {
  const previousFetch = globalThis.fetch;

  const mockedFetch: typeof fetch = async (input, init) => {
    const response = await previousFetch(input, init);
    if (!isSubmitRequest(input, init) || !response.ok) return response;

    const body = (await response.json()) as { result?: RippledSubmitResult };
    const realResult = body.result?.engine_result;
    if (body.result && realResult !== undefined) {
      body.result = {
        ...body.result,
        engine_result: "terQUEUED",
        engine_result_code: -89,
        engine_result_message: "Held until escalated fee drops.",
        applied: false,
        queued: true,
      };
    }
    onMocked(realResult);
    return new Response(JSON.stringify(body), {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };

  globalThis.fetch = mockedFetch;
  try {
    return await action();
  } finally {
    if (globalThis.fetch === mockedFetch) globalThis.fetch = previousFetch;
  }
}

const OLLAMA_CFG_KEY = 'personal-space-ollama-cfg-v1';

export interface OllamaConfig {
  baseUrl: string;
  model: string;
}

const DEFAULT_CONFIG: OllamaConfig = {
  baseUrl: 'http://127.0.0.1:11434',
  model: 'gemma4:12b',
};

export function loadOllamaConfig(): OllamaConfig {
  try {
    const raw = localStorage.getItem(OLLAMA_CFG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<OllamaConfig>;
    return {
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim().replace(/\/+$/, '')
          : DEFAULT_CONFIG.baseUrl,
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : DEFAULT_CONFIG.model,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveOllamaConfig(cfg: OllamaConfig): OllamaConfig {
  const normalized: OllamaConfig = {
    baseUrl: cfg.baseUrl.trim().replace(/\/+$/, '') || DEFAULT_CONFIG.baseUrl,
    model: cfg.model.trim() || DEFAULT_CONFIG.model,
  };
  try {
    localStorage.setItem(OLLAMA_CFG_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

export async function fetchOllamaModels(baseUrl: string): Promise<string[]> {
  const url = `${baseUrl.replace(/\/+$/, '')}/api/tags`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    models?: Array<{ name?: string }>;
  };
  return (data.models ?? [])
    .map((m) => m.name)
    .filter((n): n is string => Boolean(n));
}

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function streamOllamaChat(params: {
  baseUrl: string;
  model: string;
  messages: OllamaChatMessage[];
  signal?: AbortSignal;
  onToken: (delta: string) => void;
}): Promise<void> {
  const url = `${params.baseUrl.replace(/\/+$/, '')}/api/chat`;
  const sendRequest = async (includeThink: boolean): Promise<Response> => {
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: params.model,
          messages: params.messages,
          stream: true,
          keep_alive: '30m',
          ...(includeThink ? { think: true } : {}),
          options: {
            num_ctx: 2048,
          },
        }),
        signal: params.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      throw new Error(
        `Не удалось подключиться к Ollama (${params.baseUrl}). Проверьте, что Ollama запущена.`
      );
    }
  };

  let res = await sendRequest(true);
  if (res.status === 400) {
    const errText = await res.text().catch(() => '');
    if (errText.toLowerCase().includes('think')) {
      res = await sendRequest(false);
    } else {
      throw new Error(
        errText
          ? `Ollama (400): ${errText}`
          : 'Ошибка Ollama: HTTP 400'
      );
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      errText
        ? `Ollama (${res.status}): ${errText}`
        : `Ошибка Ollama: HTTP ${res.status}`
    );
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Поток ответа Ollama недоступен');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let newlineIdx = buffer.indexOf('\n');
    while (newlineIdx !== -1) {
      const line = buffer.slice(0, newlineIdx).trim();
      buffer = buffer.slice(newlineIdx + 1);
      if (line) {
        try {
          const chunk = JSON.parse(line) as {
            message?: { content?: string };
            error?: string;
          };
          if (chunk.error) {
            throw new Error(chunk.error);
          }
          if (chunk.message?.content) {
            params.onToken(chunk.message.content);
          }
        } catch (parseErr) {
          if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
            throw parseErr;
          }
        }
      }
      newlineIdx = buffer.indexOf('\n');
    }
  }

  const tail = buffer.trim();
  if (tail) {
    try {
      const chunk = JSON.parse(tail) as {
        message?: { content?: string };
        error?: string;
      };
      if (chunk.error) throw new Error(chunk.error);
      if (chunk.message?.content) params.onToken(chunk.message.content);
    } catch {
      // Ignore trailing partial chunk
    }
  }
}

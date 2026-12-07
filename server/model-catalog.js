const MODEL_CATALOG = {
  openai: {
    label: 'OpenAI',
    docsUrl: 'https://platform.openai.com/docs/models',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'gpt-4.1', label: 'GPT-4.1', recommended: true },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
      { id: 'gpt-4o', label: 'GPT-4o' },
      { id: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    ],
  },
  gemini: {
    label: 'Google Gemini',
    docsUrl: 'https://ai.google.dev/gemini-api/docs/models/gemini-v2',
    supportsCustomModel: true,
    models: [
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', recommended: true },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite' },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
    ],
  },
  openrouter: {
    label: 'OpenRouter (All Models)',
    docsUrl: 'https://openrouter.ai/models',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'openai/gpt-4.1', label: 'OpenAI GPT-4.1', recommended: true },
      { id: 'openai/gpt-4.1-mini', label: 'OpenAI GPT-4.1 Mini' },
      { id: 'google/gemini-2.5-pro', label: 'Google Gemini 2.5 Pro' },
      { id: 'google/gemini-2.5-flash', label: 'Google Gemini 2.5 Flash' },
      { id: 'anthropic/claude-sonnet-4.5', label: 'Anthropic Claude Sonnet 4.5' },
      { id: 'anthropic/claude-haiku-4.5', label: 'Anthropic Claude Haiku 4.5' },
      { id: 'x-ai/grok-4.3', label: 'xAI Grok 4.3' },
      { id: 'deepseek/deepseek-v4-flash', label: 'DeepSeek V4 Flash' },
      { id: 'mistralai/mistral-medium-3.5', label: 'Mistral Medium 3.5' },
      { id: 'meta-llama/llama-3.3-70b-instruct', label: 'Meta Llama 3.3 70B' },
    ],
  },
  freemodel: {
    label: 'FreeModel',
    docsUrl: 'https://freemodel.in/docs/getting-started',
    baseUrl: 'https://freemodel.in/v1',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'gpt-6-luna', label: 'GPT-6 Luna', recommended: true },
      { id: 'deepseek-v4.1-flash-1017', label: 'DeepSeek V4.1 Flash 1017' },
      { id: 'claude-haiku-5.5', label: 'Claude Haiku 5.5' },
      { id: 'grok-4.7', label: 'Grok 4.7' },
      { id: 'glm-5.3-flash', label: 'GLM 5.3 Flash' },
    ],
  },
  together: {
    label: 'Together AI',
    docsUrl: 'https://docs.together.ai/docs/openai-api-compatibility',
    baseUrl: 'https://api.together.xyz/v1',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', label: 'Llama 3.3 70B Turbo', recommended: true },
      { id: 'Qwen/Qwen2.5-72B-Instruct-Turbo', label: 'Qwen 2.5 72B Turbo' },
      { id: 'deepseek-ai/DeepSeek-V3', label: 'DeepSeek V3' },
    ],
  },
  fireworks: {
    label: 'Fireworks AI',
    docsUrl: 'https://docs.fireworks.ai/guides/querying-text-models',
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'accounts/fireworks/models/llama-v3p1-70b-instruct', label: 'Llama 3.1 70B Instruct', recommended: true },
      { id: 'accounts/fireworks/models/deepseek-v3p1', label: 'DeepSeek V3.1' },
      { id: 'accounts/fireworks/models/qwen3-235b-a22b', label: 'Qwen3 235B' },
    ],
  },
  cerebras: {
    label: 'Cerebras',
    docsUrl: 'https://inference-docs.cerebras.ai/api-reference/chat-completions',
    baseUrl: 'https://api.cerebras.ai/v1',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'llama-3.3-70b', label: 'Llama 3.3 70B', recommended: true },
      { id: 'qwen-3-32b', label: 'Qwen 3 32B' },
      { id: 'llama3.1-8b', label: 'Llama 3.1 8B' },
    ],
  },
  deepinfra: {
    label: 'DeepInfra',
    docsUrl: 'https://deepinfra.com/docs/inference/overview',
    baseUrl: 'https://api.deepinfra.com/v1/openai',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'meta-llama/Meta-Llama-3.1-70B-Instruct', label: 'Llama 3.1 70B Instruct', recommended: true },
      { id: 'Qwen/Qwen3-235B-A22B-Instruct-2507', label: 'Qwen3 235B Instruct' },
      { id: 'deepseek-ai/DeepSeek-V3.1', label: 'DeepSeek V3.1' },
    ],
  },
  huggingface: {
    label: 'Hugging Face Inference',
    docsUrl: 'https://huggingface.co/docs/huggingface.js/guides/providers',
    baseUrl: 'https://router.huggingface.co/v1',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'meta-llama/Llama-3.1-8B-Instruct', label: 'Llama 3.1 8B Instruct', recommended: true },
      { id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen 2.5 72B Instruct' },
      { id: 'deepseek-ai/DeepSeek-R1', label: 'DeepSeek R1' },
    ],
  },
  ollama: {
    label: 'Ollama (local)',
    docsUrl: 'https://docs.ollama.com/api/openai-compatibility',
    baseUrl: 'http://localhost:11434/v1',
    supportsCustomModel: true,
    remoteCatalog: true,
    optionalApiKey: true,
    models: [
      { id: 'llama3.2', label: 'Llama 3.2 (local)', recommended: true },
      { id: 'qwen2.5-coder', label: 'Qwen 2.5 Coder (local)' },
      { id: 'deepseek-r1', label: 'DeepSeek R1 (local)' },
    ],
  },
  lmstudio: {
    label: 'LM Studio (local)',
    docsUrl: 'https://lmstudio.ai/docs/app/api/endpoints/openai',
    baseUrl: 'http://localhost:1234/v1',
    supportsCustomModel: true,
    remoteCatalog: true,
    optionalApiKey: true,
    models: [
      { id: 'local-model', label: 'Loaded LM Studio model', recommended: true },
    ],
  },
  anthropic: {
    label: 'Anthropic Claude',
    docsUrl: 'https://platform.claude.com/docs/en/about-claude/models/overview',
    supportsCustomModel: true,
    models: [
      { id: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5', recommended: true },
      { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5' },
      { id: 'claude-opus-4-1', label: 'Claude Opus 4.1' },
    ],
  },
  xai: {
    label: 'xAI Grok',
    docsUrl: 'https://docs.x.ai/docs/models',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'grok-4.3', label: 'Grok 4.3', recommended: true },
      { id: 'grok-build-0.1', label: 'Grok Build 0.1' },
    ],
  },
  deepseek: {
    label: 'DeepSeek',
    docsUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'deepseek-flash', label: 'DeepSeek Flash', recommended: true },
      { id: 'deepseek-chat', label: 'DeepSeek Chat' },
      { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner' },
    ],
  },
  mistral: {
    label: 'Mistral AI',
    docsUrl: 'https://docs.mistral.ai/models/overview',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'mistral-medium-latest', label: 'Mistral Medium (latest)', recommended: true },
      { id: 'mistral-small-latest', label: 'Mistral Small (latest)' },
      { id: 'mistral-large-latest', label: 'Mistral Large (latest)' },
      { id: 'codestral-latest', label: 'Codestral' },
    ],
  },
  groq: {
    label: 'Groq',
    docsUrl: 'https://console.groq.com/docs/models',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile', recommended: true },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
      { id: 'openai/gpt-oss-120b', label: 'GPT OSS 120B' },
      { id: 'openai/gpt-oss-20b', label: 'GPT OSS 20B' },
    ],
  },
  perplexity: {
    label: 'Perplexity Sonar',
    docsUrl: 'https://docs.perplexity.ai/docs/sonar/models',
    supportsCustomModel: true,
    remoteCatalog: true,
    models: [
      { id: 'sonar-pro', label: 'Sonar Pro', recommended: true },
      { id: 'sonar', label: 'Sonar' },
      { id: 'sonar-reasoning-pro', label: 'Sonar Reasoning Pro' },
      { id: 'sonar-deep-research', label: 'Sonar Deep Research' },
    ],
  },
  custom: {
    label: 'Custom / local OpenAI-compatible',
    docsUrl: 'https://github.com/Gokul369Raj/aliya-ai-2#ai-configuration',
    supportsCustomModel: true,
    models: [
      { id: '__custom__', label: 'Enter a model ID', recommended: true },
    ],
  },
};

function getModelCatalog() {
  return MODEL_CATALOG;
}

function getDefaultModel(provider) {
  const catalog = MODEL_CATALOG[provider];
  return catalog?.models.find((model) => model.recommended)?.id || catalog?.models[0]?.id || '';
}

const DISCOVERY_BASE_URLS = Object.freeze({
  openai: 'https://api.openai.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  xai: 'https://api.x.ai/v1',
  deepseek: 'https://api.deepseek.com/v1',
  mistral: 'https://api.mistral.ai/v1',
  groq: 'https://api.groq.com/openai/v1',
  perplexity: 'https://api.perplexity.ai',
  freemodel: 'https://freemodel.in/v1',
  together: 'https://api.together.xyz/v1',
  fireworks: 'https://api.fireworks.ai/inference/v1',
  cerebras: 'https://api.cerebras.ai/v1',
  deepinfra: 'https://api.deepinfra.com/v1/openai',
  huggingface: 'https://router.huggingface.co/v1',
  ollama: 'http://localhost:11434/v1',
  lmstudio: 'http://localhost:1234/v1',
});

async function discoverProviderModels(provider, apiKey) {
  const baseUrl = DISCOVERY_BASE_URLS[provider];
  if (!baseUrl) throw new Error('This provider does not expose a compatible model catalog.');
  const optionalApiKey = MODEL_CATALOG[provider]?.optionalApiKey;
  if (!optionalApiKey && (typeof apiKey !== 'string' || !apiKey.trim())) throw new Error('API key is required to load models.');

  const headers = {};
  if (typeof apiKey === 'string' && apiKey.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;

  const response = await fetch(`${baseUrl}/models`, {
    headers,
    signal: AbortSignal.timeout(10000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Could not load ${provider} models (HTTP ${response.status}). Check the key, scope and quota.`);
  }
  const models = Array.isArray(payload?.data)
    ? payload.data
      .filter((item) => item && typeof item.id === 'string' && item.id.trim())
      .map((item) => ({
        id: item.id,
        label: item.name || item.id,
        contextWindow: item.context_length || item.context_window,
        capabilities: item.capabilities,
      }))
    : [];
  if (!models.length) throw new Error(`${provider} returned no usable chat models.`);
  return models;
}

module.exports = {
  discoverProviderModels,
  getDefaultModel,
  getModelCatalog,
  getProviderBaseUrl(provider) {
    return MODEL_CATALOG[provider]?.baseUrl || DISCOVERY_BASE_URLS[provider] || '';
  },
  providerRequiresApiKey(provider) {
    return !MODEL_CATALOG[provider]?.optionalApiKey && provider !== 'custom';
  },
};

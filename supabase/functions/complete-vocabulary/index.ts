// Edge Function `complete-vocabulary`: con un modelo de OpenRouter sugiere traducción,
// pronunciación, ejemplo y nota de una palabra, o (kind = "mnemonic") un truco para recordarla.
// No guarda nada: el usuario revisa y decide.
// La clave de OpenRouter solo existe aquí (secreto OPENROUTER_API_KEY).
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { createHandler } from './handler.ts';
import { createRateLimiter, readConfig } from './logic.ts';

const config = readConfig((name) => Deno.env.get(name));
const apiKey = (Deno.env.get('OPENROUTER_API_KEY') ?? '').trim();
const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const publishableKey = projectKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');

// Solo booleanos: nunca se registran valores de claves.
console.log(
  JSON.stringify({
    event: 'boot',
    openRouterKeyPresent: apiKey.length > 0,
    supabasePublishableKeyPresent: publishableKey.length > 0,
    model: config.model,
  }),
);

/** Cliente que actúa como el usuario: respeta RLS. */
function userClient(authorization: string) {
  return createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(
  createHandler({
    apiKey,
    config,
    authenticate: async (authorization) => {
      if (!publishableKey) return null;
      const { data, error } = await userClient(authorization).auth.getUser(authorization.slice(7));
      const user = data?.user;
      return error || !user ? null : { id: user.id, isAnonymous: !!user.is_anonymous };
    },
    loadSetContext: async (authorization, setId) => {
      const { data } = await userClient(authorization)
        .from('study_sets')
        .select('name, description')
        .eq('id', setId)
        .maybeSingle();
      return data ?? null;
    },
    allow: createRateLimiter(config.perMinuteLimit),
    fetch: (input, init) => fetch(input, init),
    log: (entry) => console.log(JSON.stringify({ event: 'complete-vocabulary', ...entry })),
  }),
);

function projectKey(jsonName: string, legacyName: string): string {
  const keys = Deno.env.get(jsonName);
  if (keys) {
    try {
      const value = (JSON.parse(keys) as Record<string, string>)['default'];
      if (value) return value;
    } catch {
      // Formato inesperado: se usa la variable heredada.
    }
  }
  return Deno.env.get(legacyName) ?? '';
}

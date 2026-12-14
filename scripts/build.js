/* Build sem bundler:
 *  1. lê as variáveis NEXT_PUBLIC_SUPABASE_* do .env (local) ou do ambiente (Vercel)
 *     e gera js/env.js para o navegador;
 *  2. copia a biblioteca @supabase/supabase-js (UMD) para js/vendor/;
 *  3. monta a pasta dist/ que a Vercel publica.
 * A chave "publishable" é feita para ficar no navegador; a segurança dos dados
 * vem das regras (RLS) do banco e do login. */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const r = (...p) => path.join(root, ...p);

function readDotEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}
const env = { ...readDotEnv(r('.env')), ...readDotEnv(r('.env.local')), ...process.env };
const pick = (...names) => names.map(n => env[n]).find(Boolean) || '';
const SUPABASE_URL = pick('NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL');
const SUPABASE_KEY = pick('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY');

if (/^sb_secret_|service_role/.test(SUPABASE_KEY)) {
  console.error('ERRO: use a chave PUBLISHABLE (sb_publishable_...), nunca a secret/service_role.');
  process.exit(1);
}

fs.writeFileSync(r('js/env.js'),
  '/* Gerado por scripts/build.js a partir do .env — não edite. */\n' +
  'window.APP_ENV = ' + JSON.stringify({ SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: SUPABASE_KEY }, null, 2) + ';\n');

fs.mkdirSync(r('js/vendor'), { recursive: true });
fs.copyFileSync(r('node_modules/@supabase/supabase-js/dist/umd/supabase.js'), r('js/vendor/supabase.js'));

// dist/ = só o que o site precisa
const FILES = ['index.html', 'manifest.webmanifest', 'sw.js', 'icon.svg', 'css', 'icons', 'js'];
fs.rmSync(r('dist'), { recursive: true, force: true });
fs.mkdirSync(r('dist'));
for (const f of FILES) fs.cpSync(r(f), r('dist', f), { recursive: true });

console.log(SUPABASE_URL && SUPABASE_KEY
  ? 'Supabase configurado: ' + SUPABASE_URL
  : 'AVISO: variáveis do Supabase ausentes — o app vai rodar só no modo local (sem nuvem).');
console.log('Build pronto em dist/');

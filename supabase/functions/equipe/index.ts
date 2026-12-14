// Edge Function "equipe": só o GERENTE cria, troca a senha ou remove contas de garçom.
// Roda no servidor do Supabase com a chave de administrador, que nunca vai para o navegador.
import { createClient } from 'npm:@supabase/supabase-js@2';

const DOMINIO = 'marcoslanches.app'; // usuário "joao" vira joao@marcoslanches.app

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ erro: 'Método não permitido' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Quem está chamando?
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: quem } = await admin.auth.getUser(token);
  if (!quem?.user) return json({ erro: 'Faça login novamente' }, 401);
  const { data: perfil } = await admin.from('perfis').select('papel').eq('id', quem.user.id).maybeSingle();
  if (perfil?.papel !== 'gerente') return json({ erro: 'Só o gerente pode fazer isso' }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ erro: 'Pedido inválido' }, 400); }
  const acao = String(body.acao || '');

  if (acao === 'criar') {
    const nome = String(body.nome || '').trim().slice(0, 40);
    const usuario = String(body.usuario || '').trim().toLowerCase();
    const senha = String(body.senha || '');
    if (!nome) return json({ erro: 'Informe o nome do garçom' }, 400);
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return json({ erro: 'Usuário: 3 a 30 letras minúsculas, números, ponto ou traço, sem espaço' }, 400);
    if (senha.length < 6) return json({ erro: 'A senha precisa ter pelo menos 6 caracteres' }, 400);
    const { data, error } = await admin.auth.admin.createUser({
      email: `${usuario}@${DOMINIO}`, password: senha, email_confirm: true, user_metadata: { nome },
    });
    if (error) {
      const existe = /already|registered|exists/i.test(error.message);
      return json({ erro: existe ? 'Já existe alguém com esse usuário' : error.message }, 400);
    }
    return json({ ok: true, id: data.user.id, usuario });
  }

  const id = String(body.id || '');
  if (!id) return json({ erro: 'Garçom não informado' }, 400);
  const { data: alvo } = await admin.from('perfis').select('papel').eq('id', id).maybeSingle();
  if (!alvo) return json({ erro: 'Conta não encontrada' }, 404);
  if (alvo.papel === 'gerente' && id !== quem.user.id) return json({ erro: 'Não é possível alterar outro gerente' }, 403);

  if (acao === 'senha') {
    const senha = String(body.senha || '');
    if (senha.length < 6) return json({ erro: 'A senha precisa ter pelo menos 6 caracteres' }, 400);
    const { error } = await admin.auth.admin.updateUserById(id, { password: senha });
    return error ? json({ erro: error.message }, 400) : json({ ok: true });
  }

  if (acao === 'remover') {
    if (id === quem.user.id) return json({ erro: 'Você não pode remover a própria conta' }, 400);
    const { error } = await admin.auth.admin.deleteUser(id);
    return error ? json({ erro: error.message }, 400) : json({ ok: true });
  }

  return json({ erro: 'Ação desconhecida' }, 400);
});

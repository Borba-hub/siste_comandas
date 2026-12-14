/* =====================================================================
 * MARCOS LANCHES — CONFIGURAÇÃO CENTRAL
 * =====================================================================
 *
 * LOGIN_ENABLED
 *   false (PADRÃO) → o app abre direto na operação normal, sem pedir login.
 *   true           → ao abrir, o garçom precisa escolher o nome e digitar o PIN.
 *
 *   Para ATIVAR o login: troque a linha abaixo para `const LOGIN_ENABLED = true;`,
 *   salve o arquivo e recarregue a página no celular.
 *
 *   Para apenas TESTAR a tela de login sem mudar nada aqui:
 *   Ajustes (ícone de engrenagem) → "Simular tela de login".
 *
 *   Observação: é um login de operação (identifica quem lançou cada comanda).
 *   Os dados ficam salvos só no próprio aparelho; não é uma proteção de segurança.
 */
const LOGIN_ENABLED = false;

/* Garçons cadastrados para a tela de login (PIN de 4 dígitos).
 * Edite nomes e PINs à vontade. */
const WAITERS = [
  { id: 'marcos', name: 'Marcos', pin: '1234' },
  { id: 'ana',    name: 'Ana',    pin: '1111' },
  { id: 'joao',   name: 'João',   pin: '2222' },
  { id: 'carla',  name: 'Carla',  pin: '3333' },
  { id: 'pedro',  name: 'Pedro',  pin: '4444' },
  { id: 'caixa',  name: 'Caixa',  pin: '0000' },
];

/* Quantidade inicial de mesas no salão (pode ser alterada em Ajustes). */
const TABLE_COUNT_DEFAULT = 20;

/* Percentual da taxa de serviço opcional no fechamento. */
const SERVICE_FEE_PERCENT = 10;

/* =====================================================================
 * IMPRESSÃO DE COMANDAS (cozinha / bar)
 * =====================================================================
 * Ao tocar em "Enviar p/ cozinha", o app monta um ticket só com os itens
 * NOVOS (e um bloco "CANCELAR" para o que foi retirado depois do envio) e
 * entrega para a impressora conforme PRINT_MODE:
 *
 *   'browser' → abre a impressão do navegador com o ticket já formatado para
 *               bobina térmica. Funciona com qualquer impressora instalada no
 *               aparelho (USB, rede ou Bluetooth). Dica: no Chrome do computador
 *               do caixa, abrir com  --kiosk-printing  imprime sem a janela.
 *
 *   'rawbt'   → PADRÃO. Android + app RawBT (Play Store, gratuito) com a
 *               impressora térmica Bluetooth pareada nele. O ticket vai em
 *               ESC/POS (negrito, letra grande, corte) direto, sem janela.
 *               Configuração única no celular: instalar o RawBT, parear a
 *               impressora no Bluetooth do Android, escolhê-la no RawBT e
 *               fazer um teste por lá.
 *
 *   'webhook' → envia o ticket por POST (JSON) para PRINT_WEBHOOK_URL, por ex.
 *               um servidorzinho no PC do caixa que repassa em ESC/POS para a
 *               impressora. Corpo enviado: { ticket: {...}, text: "..." }.
 *               Só marca como enviado se o servidor responder 2xx.
 *
 *   'none'    → não imprime; apenas marca os itens como enviados.
 *
 * Toda a integração passa pela função deliverTicket() em js/app.js; é lá que
 * se pluga outro tipo de impressora se precisar.
 */
const PRINT_MODE = 'rawbt';        // impressora Bluetooth no Android (via app RawBT)
const PRINT_WEBHOOK_URL = 'http://192.168.0.10:9100/imprimir';
const PRINT_PAPER_MM = 58;          // largura da bobina: 58 (mais comum nas Bluetooth) ou 80
const PRINT_COPIES = 1;             // vias por envio (modo browser imprime 1 por vez)

/* Bebidas também saem no ticket? true = saem num bloco "BAR" separado.
 * false = só comida vai para o ticket (bebidas são marcadas como enviadas). */
const TICKET_INCLUDE_DRINKS = true;

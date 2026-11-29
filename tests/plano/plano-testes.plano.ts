// Plano de Testes E2 v1.3 (TC01–TC17) automatizado contra o backend Express.
// Diferenças em relação ao plano escrito para o json-server:
// - Senha das contas: SEED_PASSWORD (padrão "senha123"); o backend exige ≥ 8 caracteres.
// - "Reset do banco" = a API sobe com banco temporário importado do base-db.json a cada execução.
//   Os casos rodam em ordem e foram escolhidos para não interferirem entre si.
// - Conferências no running-db.json viram consultas à API.
import { test, expect, type Page } from '@playwright/test';

const SENHA = process.env.SEED_PASSWORD || 'senha123';
const API = 'http://127.0.0.1:3203/api';
const BANDA = 'Banda de Pífanos Tradicional em Terracota';
const HOMEM_MEIA_NOITE = 'Réplica em Miniatura do Homem da Meia-Noite de Olinda';

type Perfil = 'Cliente' | 'Artesão' | 'Admin';
const rotaLogin: Record<Perfil, string> = { Cliente: '/customer/login', Artesão: '/artesao/login', Admin: '/admin/login' };

async function login(page: Page, perfil: Perfil, email: string, senha = SENHA, esperarPainel = true) {
  await page.goto(rotaLogin[perfil]);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: `Entrar como ${perfil}` }).click();
  if (esperarPainel) await expect(page).not.toHaveURL(/\/login/);
}

async function sair(page: Page) {
  await page.evaluate(() => localStorage.clear());
}

async function abrirProduto(page: Page, busca: string, titulo: string) {
  await page.goto('/');
  await page.getByPlaceholder(/Search crafts/).fill(busca);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByText(titulo).first().click();
  await expect(page).toHaveURL(/\/product\//);
  return page.url();
}

async function comprar(page: Page, metodo: 'PIX' | 'CARTAO' = 'PIX') {
  // Divergência do plano: "Adicionar ao Carrinho" já leva ao checkout (sem passar pela gaveta),
  // e o checkout é uma página única com a forma de pagamento em um select.
  await page.getByRole('button', { name: 'Adicionar ao Carrinho' }).click();
  await expect(page).toHaveURL(/\/customer\/checkout/);
  const confirmar = page.getByRole('button', { name: 'Confirmar pedido' });
  await expect(confirmar).toBeDisabled(); // R1: sem endereço selecionado
  await page.getByText(/Rua das Flores/).first().click();
  await page.locator('#metodo-pagamento').selectOption(metodo);
  await confirmar.click();
}

async function apiLogin(email: string) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, senha: SENHA }) });
  return (await r.json()).token as string;
}

/** Card de pedido em "Meus Pedidos": menor bloco com o título e um selo de situação. */
function cardPedido(page: Page, titulo: string, selo: string | RegExp = /Aguardando Envio|Enviado|Entregue/) {
  return page.locator('div').filter({ hasText: titulo }).filter({ has: page.getByText(selo) }).last();
}

function linhaVenda(page: Page, titulo: string, comprador: string) {
  return page.getByRole('row').filter({ hasText: titulo }).filter({ hasText: comprador });
}

async function declararPostagem(page: Page, titulo: string, comprador: string, codigo: string) {
  await linhaVenda(page, titulo, comprador).getByRole('button', { name: 'Declarar Postagem' }).click();
  await page.getByLabel('Código de Postagem (Rastreio)').fill(codigo);
  await page.getByRole('button', { name: 'Salvar Envio' }).click();
}

test.describe('TS01 — transições válidas', () => {
  test('TC01: compra de produto em estoque', async ({ page }) => {
    await login(page, 'Cliente', 'comprador@gmail.com');
    await expect(page).toHaveURL(/\/customer$/);
    const url = await abrirProduto(page, 'Banda de Pífanos', BANDA);
    await expect(page.getByText('Estoque total: 19')).toBeVisible();
    await comprar(page);
    await expect(page.getByRole('heading', { name: 'Pedido confirmado!' })).toBeVisible();
    await page.goto('/customer/pedidos');
    await expect(cardPedido(page, BANDA, 'Aguardando Envio')).toBeVisible();
    await page.goto(url);
    await expect(page.getByText('Estoque total: 18')).toBeVisible();
    await sair(page);
    await login(page, 'Artesão', 'artesao1@folcstore.com.br');
    await expect(linhaVenda(page, BANDA, 'Cliente 1 Folc').getByRole('button', { name: 'Declarar Postagem' })).toBeVisible();
  });

  test('TC02: registro de postagem com código válido', async ({ page }) => {
    await login(page, 'Artesão', 'artesao1@folcstore.com.br');
    await declararPostagem(page, BANDA, 'Cliente 1 Folc', 'AB123456789BR');
    const linha = linhaVenda(page, BANDA, 'Cliente 1 Folc').filter({ hasText: 'AB123456789BR' });
    await expect(linha.getByText('Rast.: AB123456789BR')).toBeVisible();
    await expect(linha.getByRole('button', { name: 'Declarar Postagem' })).toHaveCount(0);
    await page.reload();
    await expect(linhaVenda(page, BANDA, 'Cliente 1 Folc').getByText('Rast.: AB123456789BR')).toBeVisible();
  });

  test('TC03: confirmação de recebimento', async ({ page }) => {
    await login(page, 'Cliente', 'comprador@gmail.com');
    await page.goto('/customer/pedidos');
    const pedido = cardPedido(page, BANDA, 'Enviado (Cód: AB123456789BR)');
    await pedido.getByRole('button', { name: 'Recebi o Produto' }).click();
    const entregue = cardPedido(page, BANDA, 'Entregue');
    await expect(entregue).toBeVisible();
    await expect(entregue.getByRole('button', { name: 'Avaliar Produto' })).toBeVisible();
  });
});

test.describe('TS02 — transições inválidas', () => {
  test('TC04: não confirma recebimento antes do envio', async ({ page }) => {
    await login(page, 'Cliente', 'cliente8@gmail.com');
    await page.goto('/customer/pedidos');
    const pedido = cardPedido(page, HOMEM_MEIA_NOITE);
    await expect(pedido.getByText('Aguardando Envio')).toBeVisible();
    await expect(pedido.getByRole('button', { name: 'Recebi o Produto' })).toHaveCount(0);
  });

  test('TC05: postagem duplicada', async ({ page }) => {
    await login(page, 'Artesão', 'artesao1@folcstore.com.br');
    const linha = linhaVenda(page, 'Carranca Tradicional do Velho Chico com Juba Flamejante', 'Cliente 80 Folc');
    await expect(linha.getByText('Rast.: BR200000159PE')).toBeVisible();
    await expect(linha.getByRole('button', { name: 'Declarar Postagem' })).toHaveCount(0);
  });

  test('TC06: compra no limite do estoque e tentativa sem estoque', async ({ page }) => {
    await login(page, 'Cliente', 'comprador@gmail.com');
    const url = await abrirProduto(page, 'Trio Nordestino', 'Trio Nordestino com Sanfona, Zabumba e Triângulo');
    await expect(page.getByText('Estoque total: 1')).toBeVisible();
    await comprar(page);
    await expect(page.getByRole('heading', { name: 'Pedido confirmado!' })).toBeVisible();
    await page.goto(url);
    await expect(page.getByText('Produto Esgotado')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Indisponível' })).toBeDisabled();
    const id = decodeURIComponent(url.split('/').pop()!).split('--').pop()!;
    const produto = await (await fetch(`${API}/produtos/${id}`)).json();
    expect(produto.quantidadeEstoque ?? 0).toBe(0);
  });
});

test.describe('TS03 — código de postagem', () => {
  test('TC07: código em formato inválido', async ({ page }) => {
    await login(page, 'Artesão', 'artesao2@folcstore.com.br');
    await declararPostagem(page, HOMEM_MEIA_NOITE, 'Cliente 8 Folc', '123ABC');
    await expect(page.getByRole('dialog').getByText(/Código de postagem inválido/)).toBeVisible();
    await page.reload();
    await expect(linhaVenda(page, HOMEM_MEIA_NOITE, 'Cliente 8 Folc').getByRole('button', { name: 'Declarar Postagem' })).toBeVisible();
    const token = await apiLogin('artesao2@folcstore.com.br');
    const pedidos = await (await fetch(`${API}/artesao/pedidos`, { headers: { authorization: `Bearer ${token}` } })).json();
    const item = pedidos.flatMap((p: { itens: object[] }) => p.itens).find((i: { tituloProduto: string }) => i.tituloProduto === HOMEM_MEIA_NOITE);
    expect(item.codigoPostagem ?? null).toBeNull();
  });

  test('TC08: código nos limites de dígitos (8 e 10)', async ({ page }) => {
    await login(page, 'Artesão', 'artesao20@folcstore.com.br');
    const colete = 'Colete Curto Autoral em Renda Renascença Preta';
    await declararPostagem(page, colete, 'Cliente 45 Folc', 'AB12345678BR');
    await expect(page.getByRole('dialog').getByText(/Código de postagem inválido/)).toBeVisible();
    await page.reload();
    await expect(linhaVenda(page, colete, 'Cliente 45 Folc').getByRole('button', { name: 'Declarar Postagem' })).toBeVisible();
    await sair(page);
    await login(page, 'Artesão', 'artesao10@folcstore.com.br');
    const almofada = 'Almofada Rendada em Richelieu e Renascença Delicada';
    await declararPostagem(page, almofada, 'Cliente 47 Folc', 'AB1234567890BR');
    await expect(page.getByRole('dialog').getByText(/Código de postagem inválido/)).toBeVisible();
    await page.reload();
    await expect(linhaVenda(page, almofada, 'Cliente 47 Folc').getByRole('button', { name: 'Declarar Postagem' })).toBeVisible();
  });
});

test.describe('TS04 — checkout', () => {
  test('TC09: sem endereço (R1) e pagamento com cartão (R3)', async ({ page }) => {
    await login(page, 'Cliente', 'comprador@gmail.com');
    await abrirProduto(page, 'Banda de Pífanos', BANDA);
    await comprar(page, 'CARTAO'); // R1 verificado dentro de comprar()
    await expect(page.getByRole('heading', { name: 'Pedido confirmado!' })).toBeVisible();
  });

  test('TC10: checkout com cartão em branco (R4)', async () => {
    test.fixme(true, 'Divergência de UI: o checkout atual não tem campos de cartão (pagamento simulado sem dados de cartão).');
  });
});

test.describe('TS05 — cadastro de produto', () => {
  async function abrirCadastro(page: Page) {
    await login(page, 'Artesão', 'artesao1@folcstore.com.br');
    await expect(page).toHaveURL(/\/artesao$/);
    await page.goto('/artesao/produtos/novo-unico');
  }
  async function preencher(page: Page, titulo: string, preco: string) {
    await page.getByLabel('Título da Peça').fill(titulo);
    await page.locator('select').first().selectOption('Cerâmica');
    await page.getByLabel('Polo Regional').fill('Caruaru, PE');
    await page.getByLabel('Nome do Artesão Responsável').fill(`Artesão ${titulo.split(' ').pop()}`);
    await page.getByPlaceholder(/Descreva a inspiração/).fill(`Peça criada para o ${titulo.split(' ').pop()}`);
    await page.getByLabel('Preço à vista (R$)').fill(preco);
  }
  async function produtosDoArtesao() {
    const token = await apiLogin('artesao1@folcstore.com.br');
    const me = await (await fetch(`${API}/auth/me`, { headers: { authorization: `Bearer ${token}` } })).json();
    return (await (await fetch(`${API}/produtos?idArtesao=${me.id}&limite=50`)).json()).dados as { titulo: string; materiaPrima: string; tecnica: string; dimensoes: object; guiaCuidados: string; sku: string; quantidadeEstoque: number }[];
  }

  test('TC11: campos obrigatórios em branco', async ({ page }) => {
    const antes = (await produtosDoArtesao()).length;
    await abrirCadastro(page);
    await page.getByRole('button', { name: 'Publicar Peça Única' }).click();
    await expect(page).toHaveURL(/novo-unico/);
    expect((await produtosDoArtesao()).length).toBe(antes);
  });

  test('TC12: só campos obrigatórios aplica valores padrão', async ({ page }) => {
    await abrirCadastro(page);
    await preencher(page, 'Produto TC12', '10,00');
    await page.getByRole('button', { name: 'Publicar Peça Única' }).click();
    await expect(page).toHaveURL(/\/artesao\/produtos$/);
    await expect(page.getByText('Produto TC12')).toBeVisible();
    const p = (await produtosDoArtesao()).find(x => x.titulo === 'Produto TC12')!;
    expect(p).toMatchObject({ materiaPrima: 'Argila regional cozida', tecnica: 'Modelagem artesanal', quantidadeEstoque: 1,
      guiaCuidados: 'Limpar com flanela seca. Proteger contra quedas e umidade excessiva.',
      dimensoes: { altura: 15, largura: 15, profundidade: 10, peso: 0.8 } });
    expect(p.sku).toMatch(/^UNI-/);
  });

  test('TC13: preço nos valores limite', async ({ page }) => {
    await abrirCadastro(page);
    await preencher(page, 'Produto TC13', '0,00');
    await page.getByRole('button', { name: 'Publicar Peça Única' }).click();
    await expect(page.getByText('Informe um título e um preço válido maior que zero.')).toBeVisible();
    await page.getByLabel('Preço à vista (R$)').fill('-1,00');
    await page.getByRole('button', { name: 'Publicar Peça Única' }).click();
    await expect(page.getByText('Informe um título e um preço válido maior que zero.')).toBeVisible();
    await page.getByLabel('Preço à vista (R$)').fill('0,01');
    await page.getByRole('button', { name: 'Publicar Peça Única' }).click();
    await expect(page).toHaveURL(/\/artesao\/produtos$/);
    expect((await produtosDoArtesao()).filter(x => x.titulo === 'Produto TC13')).toHaveLength(1);
  });
});

test.describe('TS06 — contas, login e acesso', () => {
  test('TC14: criação de conta de comprador e de artesão', async ({ page }) => {
    await page.goto('/customer/register');
    await page.getByLabel('Nome Completo').fill('Comprador TC14');
    await page.getByLabel('CPF').fill('111.444.777-35');
    await page.getByLabel('Telefone').fill('(81) 99999-0001');
    await page.getByLabel('E-mail').fill('comprador.tc14@teste.com');
    await page.getByLabel('Senha').fill('Teste@123');
    await page.getByLabel('CEP').fill('50000-000');
    await page.getByLabel('Rua / Logradouro').fill('Rua do Teste');
    await page.getByLabel('Número').fill('100');
    await page.getByLabel('Bairro').fill('Centro');
    await page.getByLabel('Cidade').fill('Recife');
    await page.getByLabel('Estado (UF)').fill('PE');
    await page.getByRole('button', { name: 'Criar conta de Comprador' }).click();
    await expect(page).toHaveURL(/\/customer$/);
    await sair(page);
    await page.goto('/artesao/register');
    await page.getByLabel('Nome Completo').fill('Artesão TC14');
    await page.getByLabel('CPF').fill('222.333.444-05');
    await page.getByLabel('Telefone').fill('(81) 99999-0002');
    await page.getByLabel('E-mail').fill('artesao.tc14@teste.com');
    await page.getByLabel('Senha').fill('Teste@123');
    await page.getByLabel('Região de Produção').fill('Caruaru, PE');
    await page.getByLabel('Biografia').fill('Conta criada no TC14.');
    await page.getByRole('button', { name: 'Criar conta de Artesão' }).click();
    await expect(page).toHaveURL(/\/artesao$/);
    const artesaos = await (await fetch(`${API}/artesaos`)).json();
    const novo = artesaos.find((a: { nome: string }) => a.nome === 'Artesão TC14');
    expect(novo).toBeTruthy();
    const perfil = await (await fetch(`${API}/artesaos/${novo.id}`)).json();
    expect(perfil).toMatchObject({ regiaoProducao: 'Caruaru, PE', biografia: 'Conta criada no TC14.' });
  });

  test('TC15: login válido dos três perfis', async ({ page }) => {
    await login(page, 'Cliente', 'comprador@gmail.com');
    await expect(page.getByText('Olá, Cliente 1 Folc!')).toBeVisible();
    await sair(page);
    await login(page, 'Artesão', 'artesao1@folcstore.com.br');
    await expect(page.getByText('Envios e Vendas da Minha Oficina')).toBeVisible();
    await sair(page);
    await login(page, 'Admin', 'admin@gmail.com');
    await expect(page.getByText('Painel Geral da Plataforma')).toBeVisible();
  });

  test('TC16: login com senha incorreta', async ({ page }) => {
    for (const [perfil, email] of [['Cliente', 'comprador@gmail.com'], ['Artesão', 'artesao1@folcstore.com.br'], ['Admin', 'admin@gmail.com']] as const) {
      await login(page, perfil, email, 'errada', false);
      await expect(page.getByText('E-mail ou senha inválidos.')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(rotaLogin[perfil]));
    }
  });

  test('TC17: acesso cruzado entre perfis', async ({ page }) => {
    await login(page, 'Cliente', 'comprador@gmail.com');
    await expect(page).toHaveURL(/\/customer$/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto('/artesao');
    await expect(page).toHaveURL(/\/artesao\/login/);
    await sair(page);
    await login(page, 'Artesão', 'artesao1@folcstore.com.br');
    await expect(page).toHaveURL(/\/artesao$/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);
  });
});

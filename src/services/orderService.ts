import { backendApi } from './backendApi';
import { sessionStore } from '@/store/sessionStore';
import type { Order } from '@/types/order';
import type { PedidoApi, ConfirmacaoCompra, ItemPedidoApi, SituacaoEntregaApi } from './commerceTypes';

const SITUACAO: Record<SituacaoEntregaApi, Order['situacaoEntrega']> = {
  AGUARDANDO_ENVIO: 'aguardadoEnvio', ENVIADO: 'Enviado', ENTREGUE: 'Entregue',
};

/** Campos de entrega de um item, no formato usado pelas telas. */
function entrega(item: ItemPedidoApi): Pick<Order, 'id' | 'situacaoEntrega' | 'codigoPostagem'> {
  return { id: item.id, situacaoEntrega: SITUACAO[item.situacaoEntrega] ?? 'aguardadoEnvio', codigoPostagem: item.codigoPostagem };
}

// Cada item de pedido do backend vira uma linha (Order), como no contrato anterior das telas.
function converterPedidos(pedidos: (PedidoApi & { comprador?: { nome: string } })[]): Order[] {
  return pedidos.flatMap(pedido => pedido.itens.map(item => ({
    idArtesao: item.idArtesao, idComprador: pedido.compradorId,
    nomeComprador: pedido.comprador?.nome || sessionStore.getState().customer?.nome || '',
    idProduto: item.produtoId, tituloProduto: item.tituloProduto, quantidade: item.quantidade,
    precoUnitario: item.precoUnitarioCentavos / 100, status: pedido.status, dataCompra: pedido.criadoEm,
    enderecoEntrega: pedido.enderecoEntrega,
    pagamento: { metodo: pedido.metodoPagamento === 'PIX' ? 'pix' : 'cartao', status: 'aprovado' as const },
    ...entrega(item), avaliado: Boolean(item.avaliacao),
  })));
}

export const orderService = {
  async confirmar(dados: ConfirmacaoCompra, chave: string): Promise<PedidoApi> {
    return (await backendApi.post<PedidoApi>('/pedidos', dados, { headers: { 'Idempotency-Key': chave } })).data;
  },
  async getComprasDoComprador(): Promise<Order[]> {
    return converterPedidos((await backendApi.get<PedidoApi[]>('/pedidos')).data);
  },
  async getVendasDoArtesao(): Promise<Order[]> {
    return converterPedidos((await backendApi.get<PedidoApi[]>('/artesao/pedidos')).data);
  },
  async getTodasCompras(): Promise<Order[]> {
    return converterPedidos((await backendApi.get<PedidoApi[]>('/admin/pedidos')).data);
  },
  /** Artesão informa o código de rastreio (AGUARDANDO_ENVIO -> ENVIADO). */
  async declararPostagem(idItem: string, codigoPostagem: string) {
    return entrega((await backendApi.patch<ItemPedidoApi>(`/artesao/pedidos/itens/${idItem}/postagem`, { codigoPostagem })).data);
  },
  /** Comprador confirma o recebimento (ENVIADO -> ENTREGUE). */
  async declararRecebimento(idItem: string) {
    return entrega((await backendApi.patch<ItemPedidoApi>(`/pedidos/itens/${idItem}/recebimento`)).data);
  },
};

import { backendApi } from './backendApi';
import { Avaliacao, NovaAvaliacao } from '@/types/avaliacao';

export const avaliacaoService = {
  /** Produto, artesão e comprador são obtidos pelo backend a partir do item do pedido. */
  async criar(avaliacao: NovaAvaliacao): Promise<Avaliacao> {
    return (await backendApi.post<Avaliacao>('/avaliacoes', avaliacao)).data;
  },
  async getPorProduto(idProduto: string | number): Promise<Avaliacao[]> {
    return (await backendApi.get<Avaliacao[]>('/avaliacoes', { params: { idProduto } })).data;
  },
  async getPorArtesao(idArtesao: string): Promise<Avaliacao[]> {
    return (await backendApi.get<Avaliacao[]>('/avaliacoes', { params: { idArtesao } })).data;
  },
};

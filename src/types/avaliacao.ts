export interface Avaliacao {
    id: string;
    idItemPedido: string;
    nomeComprador: string;
    idArtesao: string;
    idProduto: string;
    nota: number;
    comentario: string;
    data: string;
}

export interface NovaAvaliacao {
    itemPedidoId: string;
    nota: number;
    comentario: string;
}

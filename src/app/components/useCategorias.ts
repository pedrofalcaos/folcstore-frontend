'use client';

import { useEffect, useState } from 'react';
import { productService } from '@/services/productService';

/** Nomes das categorias cadastradas no backend (o produto precisa usar uma delas). */
export function useCategorias(): string[] {
  const [categorias, setCategorias] = useState<string[]>([]);
  useEffect(() => {
    let ativo = true;
    productService.getCategorias().then(nomes => { if (ativo) setCategorias(nomes); }).catch(() => {});
    return () => { ativo = false; };
  }, []);
  return categorias;
}

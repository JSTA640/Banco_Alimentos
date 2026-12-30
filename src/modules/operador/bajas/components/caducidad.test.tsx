import { cleanup, render, screen } from '@testing-library/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, expect, it, vi } from 'vitest';
import { formatLongDate } from '@/lib/dateUtils';
import { createOperadorInventoryDataService } from '../../inventario/services/inventoryDataService';
import BajaProductoModal from './BajaProductoModal';
import AlertasVencimiento from './AlertasVencimiento';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ['2028-02-28T23:59:59', 1],
  ['2028-02-29T00:00:00', 0],
  ['2028-02-29T23:59:59', 0],
  ['2028-03-01T00:00:00', -1],
] as const)('mantiene el día de vencimiento en inventario y bajas a las %s', async (ahora, dias) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(ahora));
  const consulta = {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({
      data: [{ fecha_vencimiento: '2028-02-29', cantidad_disponible: 3 }],
      error: null,
    }),
  };
  const servicio = createOperadorInventoryDataService(consulta as unknown as SupabaseClient);
  const { data } = await servicio.fetchInventario();
  const item = data?.[0];
  if (!item) throw new Error('Falta el producto');
  render(<BajaProductoModal isOpen item={item} onClose={vi.fn()} onSuccess={vi.fn()} />);
  expect.soft(item.producto.dias_para_vencer).toBe(dias);
  expect.soft(item.producto.estado_caducidad === 'vencido').toBe(dias < 0);
  expect.soft(screen.queryByText(/29\/02\/2028/)).toBeInTheDocument();
  expect(Boolean(screen.queryByText(/\(VENCIDO\)/))).toBe(dias < 0);
});

it('conserva la fecha larga del detalle sin convertirla a UTC', () => {
  expect(formatLongDate('2028-02-29')).toBe('29 de febrero de 2028');
});

it('muestra la fecha original en la alerta de vencimiento', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      estadisticas: {
        total: 1, total_vencidos: 0, total_proximos: 1,
        cantidad_total_vencidos: 0, cantidad_total_proximos: 3,
        por_prioridad: { vencidos: 0, alta: 1 },
      },
      alertas: [{
        id_entrada: 'entrada', nombre_producto: 'Arroz', fecha_caducidad: '2028-02-29',
        dias_para_vencer: 1, prioridad: 'alta', cantidad_disponible: 3, deposito: { nombre: 'A' },
      }],
    }),
  }));
  render(<AlertasVencimiento autoRefresh={false} />);
  expect(await screen.findByText(/Vence:/)).toHaveTextContent('29/02/2028');
});

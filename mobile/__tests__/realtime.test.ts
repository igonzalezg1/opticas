import { RealtimeChannel, SocketLike } from '../src/app/core/services/realtime';
import { ApiError } from '../src/app/core/services/api-error';

jest.mock('../src/app/core/services/api-client', () => ({ apiClient: {} }));

function fakeSocket() {
  const socket: SocketLike & { sent: string[] } = {
    readyState: 1,
    sent: [],
    onmessage: null,
    onclose: null,
    onerror: null,
    send(data: string) {
      socket.sent.push(data);
    },
    close: jest.fn(),
  };
  return socket;
}

function setup() {
  const sockets: Array<ReturnType<typeof fakeSocket>> = [];
  const urls: string[] = [];
  const fetchTicket = jest.fn(() =>
    Promise.resolve({ ticket: `T${sockets.length + 1}`, expiresIn: 30 })
  );
  const channel = new RealtimeChannel({
    fetchTicket,
    createSocket: (url) => {
      urls.push(url);
      const socket = fakeSocket();
      sockets.push(socket);
      return socket;
    },
    apiUrl: 'http://localhost:3000/api',
  });
  const frame = (index: number, type: string, data?: unknown) =>
    sockets[index].onmessage?.({ data: JSON.stringify({ type, data }) });
  const close = (index: number, code: number) => sockets[index].onclose?.({ code });
  return { channel, sockets, urls, fetchTicket, frame, close };
}

const flush = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('tiempo real', () => {
  it('pide un boleto, abre el socket con él y queda en línea al recibir ready', async () => {
    const { channel, urls, frame, fetchTicket } = setup();
    channel.setSession(true);
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(1);
    expect(urls).toEqual(['ws://localhost:3000/api/realtime?ticket=T1']);
    expect(channel.status).toBe('connecting');
    frame(0, 'ready');
    expect(channel.status).toBe('online');
  });

  it('entrega cada evento solo a quien lo pidió', async () => {
    const { channel, frame } = setup();
    const stock = jest.fn();
    const sales = jest.fn();
    channel.on('stock.updated', stock);
    channel.on('sale.updated', sales);
    channel.setSession(true);
    await flush();
    frame(0, 'ready');
    frame(0, 'stock.updated', { productId: 4, branchId: 1, available: 2 });
    expect(stock).toHaveBeenCalledWith({ productId: 4, branchId: 1, available: 2 });
    expect(sales).not.toHaveBeenCalled();
  });

  it('reconecta con un boleto nuevo tras una caída y avisa resync', async () => {
    const { channel, frame, close, fetchTicket, urls } = setup();
    const resync = jest.fn();
    channel.onResync(resync);
    channel.setSession(true);
    await flush();
    frame(0, 'ready');
    expect(resync).not.toHaveBeenCalled();

    close(0, 1006);
    expect(channel.status).toBe('offline');
    await jest.advanceTimersByTimeAsync(1_500);
    expect(fetchTicket).toHaveBeenCalledTimes(2);
    expect(urls[1]).toContain('ticket=T2');
    frame(1, 'ready');
    expect(channel.status).toBe('online');
    expect(resync).toHaveBeenCalledTimes(1);
  });

  it('el evento resync del servidor avisa a los suscriptores', async () => {
    const { channel, frame } = setup();
    const resync = jest.fn();
    channel.onResync(resync);
    channel.setSession(true);
    await flush();
    frame(0, 'ready');
    frame(0, 'resync');
    expect(resync).toHaveBeenCalledTimes(1);
  });

  it('con 4401 prueba una vez más con otro boleto y luego no reintenta hasta que haya sesión', async () => {
    const { channel, close, fetchTicket } = setup();
    channel.setSession(true);
    await flush();
    close(0, 4401);
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(2);
    close(1, 4401);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(fetchTicket).toHaveBeenCalledTimes(2);
    expect(channel.status).toBe('offline');

    channel.setSession(false);
    channel.setSession(true);
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(3);
  });

  it('con 4409 espera más antes de volver a intentar', async () => {
    const { channel, close, fetchTicket } = setup();
    channel.setSession(true);
    await flush();
    close(0, 4409);
    await jest.advanceTimersByTimeAsync(5_000);
    expect(fetchTicket).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(40_000);
    expect(fetchTicket).toHaveBeenCalledTimes(2);
  });

  it('no reintenta si el boleto se rechaza por sesión', async () => {
    const { channel, fetchTicket } = setup();
    fetchTicket.mockRejectedValueOnce(new ApiError(401));
    channel.setSession(true);
    await flush();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(fetchTicket).toHaveBeenCalledTimes(1);
  });

  it('se cierra en segundo plano y al volver reconecta avisando resync', async () => {
    const { channel, sockets, frame, fetchTicket } = setup();
    const resync = jest.fn();
    channel.onResync(resync);
    channel.setSession(true);
    await flush();
    frame(0, 'ready');

    channel.setForeground(false);
    expect(sockets[0].close).toHaveBeenCalled();
    expect(channel.status).toBe('offline');
    await jest.advanceTimersByTimeAsync(60_000);
    expect(fetchTicket).toHaveBeenCalledTimes(1);

    channel.setForeground(true);
    await flush();
    frame(1, 'ready');
    expect(resync).toHaveBeenCalledTimes(1);
  });

  it('manda ping en cada latido y cierra si no llega pong', async () => {
    const { channel, sockets, frame } = setup();
    channel.setSession(true);
    await flush();
    frame(0, 'ready');
    await jest.advanceTimersByTimeAsync(25_000);
    expect(sockets[0].sent).toEqual([JSON.stringify({ type: 'ping' })]);
    await jest.advanceTimersByTimeAsync(10_000);
    expect(sockets[0].close).toHaveBeenCalledWith(4000);
  });
});

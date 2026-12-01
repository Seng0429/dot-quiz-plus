/** @jest-environment node */
import { GET } from './route';

describe('GET /api/health', () => {
  it('reports that the host app is up', async () => {
    const response = GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, app: 'host' });
  });
});

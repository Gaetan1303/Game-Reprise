import { describe, expect, it, vi } from 'vitest';
import { createCommandRunner } from './command-runner.js';

describe('createCommandRunner', () => {
  it('libère le verrou après un échec de commande et autorise une nouvelle tentative', async () => {
    const send = vi.fn()
      .mockRejectedValueOnce(new Error('Erreur réseau'))
      .mockResolvedValueOnce({ ok: true });
    const showToast = vi.fn();
    const refresh = vi.fn().mockResolvedValue(undefined);
    const runCommand = createCommandRunner({ showToast, refresh });

    await expect(runCommand({ send })).resolves.toBeNull();
    await expect(runCommand({ send })).resolves.toEqual({ ok: true });

    expect(send).toHaveBeenCalledTimes(2);
    expect(showToast).toHaveBeenCalledWith('Erreur réseau', 'error');
  });

  it('libère le verrou si le rafraîchissement échoue après une commande réussie', async () => {
    const send = vi.fn().mockResolvedValue('done');
    const showToast = vi.fn();
    const refresh = vi.fn()
      .mockRejectedValueOnce(new Error('Vue indisponible'))
      .mockResolvedValueOnce(undefined);
    const runCommand = createCommandRunner({ showToast, refresh });

    await expect(runCommand({ send })).resolves.toBe('done');
    await expect(runCommand({ send })).resolves.toBe('done');
    expect(send).toHaveBeenCalledTimes(2);
  });
});

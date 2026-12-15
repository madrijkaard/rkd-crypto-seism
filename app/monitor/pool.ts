/** Executa worker para cada item com no máximo `concurrency` em andamento ao mesmo tempo. Erros do worker não param o pool. */
export async function runPool<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
  shouldStop: () => boolean = () => false,
): Promise<void> {
  let next = 0;
  const lanes = Math.max(1, Math.min(concurrency, items.length));
  const lane = async () => {
    while (!shouldStop()) {
      const i = next++;
      if (i >= items.length) return;
      try {
        await worker(items[i], i);
      } catch {
        // o worker é responsável por registrar o próprio erro
      }
    }
  };
  await Promise.all(Array.from({ length: lanes }, lane));
}

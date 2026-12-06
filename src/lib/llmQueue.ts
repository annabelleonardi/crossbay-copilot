// 串行队列：同一 server 实例内，知乎/直答的模型调用一次只跑一个。
// 并行调用会失败（直答端点并发受限），因此用 promise 链串行化。
let tail: Promise<unknown> = Promise.resolve();

export function enqueueLlm<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task);
  tail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

import { app } from './app';
import { config } from './config';
import { closeDatabases, connectMongo } from './db';
import { initializeAndSeed } from './seed';

async function start(): Promise<void> {
  await connectMongo();
  await initializeAndSeed();
  const server = app.listen(config.PORT, () => {
    console.log(`Kotoduo API listening on port ${config.PORT}`);
  });

  const shutdown = async (): Promise<void> => {
    server.close(async (error) => {
      if (error) {
        console.error('HTTP server shutdown failed', error);
        process.exitCode = 1;
      }
      try {
        await closeDatabases();
      } catch (closeError) {
        console.error('Database shutdown failed', closeError);
        process.exitCode = 1;
      }
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch(async (error: unknown) => {
  console.error('API startup failed', error);
  await closeDatabases().catch((closeError: unknown) => {
    console.error('Database shutdown after startup failure failed', closeError);
  });
  process.exitCode = 1;
});

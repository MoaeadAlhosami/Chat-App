import { env } from './config/env';
import { createServer } from './server';
import { initSocket } from './sockets';

const { httpServer, io } = createServer();
initSocket(io);

httpServer.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${env.port}`);
});

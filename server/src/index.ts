import { createApp } from './app';

const port = Number(process.env.PORT) || 4000;
const app = createApp();

app.listen(port, () => {
  console.log(
    JSON.stringify({
      level: 'info',
      msg: 'Project X Express API listening',
      port,
      phase6MonetizationLocked: true,
    }),
  );
});

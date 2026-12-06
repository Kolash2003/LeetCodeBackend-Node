import app from './app';
import { serverConfig } from './config';
import logger from './config/logger.config';
import { connectDB } from './config/db.config';

app.listen(serverConfig.PORT, async () => {
    logger.info(`Server is running on http://localhost:${serverConfig.PORT}`);
    logger.info(`Press Ctrl+C to stop the server.`);

    await connectDB();
});

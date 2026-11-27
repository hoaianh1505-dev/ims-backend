import * as dotenv from 'dotenv';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { Logger } from '@nestjs/common';

export async function runStandaloneSeed(
  seedFn: (dataSource: DataSource, logger: Logger) => Promise<any>,
  seedName: string,
) {
  const envFile = process.env.ENV_FILE || '.env';
  dotenv.config({ path: path.resolve(process.cwd(), envFile), override: true });

  const logger = new Logger(seedName);
  const host = process.env.DB_HOST || 'localhost';
  const dbName = process.env.DB_DATABASE || process.env.DB_NAME || 'ims_db';
  const isSsl = process.env.DB_SSL === 'true';

  logger.log(`=== BẮT ĐẦU CHẠY SEED: ${seedName} (${envFile} -> ${host}/${dbName}) ===`);

  const dataSource = new DataSource({
    type: 'postgres',
    host,
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD,
    database: dbName,
    synchronize: false,
    logging: false,
    ssl: isSsl ? { rejectUnauthorized: false } : false,
    entities: [path.resolve(__dirname, '../**/*.entity{.ts,.js}')],
  });

  try {
    await dataSource.initialize();
    await seedFn(dataSource, logger);
    logger.log(`=== HOÀN THÀNH SEED: ${seedName} THÀNH CÔNG ===`);
  } catch (error) {
    logger.error(`Lỗi khi thực thi seed ${seedName}:`, error);
    process.exitCode = 1;
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

import { Injectable, OnApplicationBootstrap, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { runAllSeeds } from '../../seeds/all.seed';
import { runFreshSeed } from '../../seeds/fresh.seed';

const CURRENT_SEED_VERSION = 'SEED_V2_LIVE_CHARTS';

@Injectable()
export class DatabaseBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger('DatabaseBootstrap');

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap() {
    try {
      // Bảng theo dõi phiên bản seed để đảm bảo nâng cấp dữ liệu mẫu chuẩn chỉ chạy ĐÚNG 1 LẦN duy nhất,
      // tuyệt đối không bao giờ xóa dữ liệu thực tế của người dùng ở các lần khởi động lại sau này.
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS system_seed_meta (
          version VARCHAR(64) PRIMARY KEY,
          applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const appliedRows = await this.dataSource.query(
        `SELECT 1 FROM system_seed_meta WHERE version = $1 LIMIT 1`,
        [CURRENT_SEED_VERSION],
      );

      if (appliedRows.length === 0) {
        this.logger.warn(
          `Chưa áp dụng phiên bản dữ liệu mẫu ${CURRENT_SEED_VERSION}. Tự động làm mới dữ liệu chuẩn (giữ nguyên tài khoản admin) với lịch sử 30 ngày đến hôm nay...`,
        );
        await runFreshSeed(this.dataSource, this.logger);
        await this.dataSource.query(
          `INSERT INTO system_seed_meta (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
          [CURRENT_SEED_VERSION],
        );
        this.logger.log(`Đã đánh dấu hoàn tất phiên bản seed ${CURRENT_SEED_VERSION}.`);
        return;
      }

      this.logger.log('Tự động kiểm tra và đồng bộ dữ liệu khởi động hệ thống...');
      await runAllSeeds(this.dataSource, this.logger);
    } catch (error) {
      this.logger.error('Lỗi khi tự động kiểm tra seed dữ liệu:', error);
    }
  }
}

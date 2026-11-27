import { Injectable, OnApplicationBootstrap, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { runAllSeeds } from '../../seeds/all.seed';
import { runFreshSeed } from '../../seeds/fresh.seed';

@Injectable()
export class DatabaseBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger('DatabaseBootstrap');

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap() {
    try {
      // Kiểm tra nếu DB production vẫn còn dữ liệu seed cũ (tên giả hoặc audit_logs bị nhân bản)
      // thì tự động dọn sạch (giữ nguyên admin) và seed lại đúng 1 lần duy nhất.
      const legacyUsers = await this.dataSource
        .query(
          `SELECT 1 FROM users WHERE display_name LIKE '%Quản Lý (%' OR display_name LIKE '%Giám Sát (%' OR display_name LIKE '%(Thủ kho%' LIMIT 1`,
        )
        .catch(() => []);

      const auditCountRows = await this.dataSource
        .query(`SELECT COUNT(*)::int AS count FROM audit_logs`)
        .catch(() => [{ count: 0 }]);

      const auditCount = Number(auditCountRows?.[0]?.count || 0);

      if (legacyUsers.length > 0 || auditCount > 50) {
        this.logger.warn(
          `Phát hiện dữ liệu seed cũ (legacyUsers=${legacyUsers.length}, auditLogs=${auditCount}). Tự động reset DB (giữ nguyên admin) và seed lại dữ liệu chuẩn...`,
        );
        await runFreshSeed(this.dataSource, this.logger);
        return;
      }

      this.logger.log('Tự động kiểm tra và seed dữ liệu mẫu khởi động hệ thống...');
      await runAllSeeds(this.dataSource, this.logger);
    } catch (error) {
      this.logger.error('Lỗi khi tự động kiểm tra seed dữ liệu:', error);
    }
  }
}

import { DataSource } from 'typeorm';
import { Logger } from '@nestjs/common';
import { NotificationEntity } from '../modules/notifications/entities/notification.entity';
import { NotificationType } from '../modules/notifications/enums/notification-type.enum';
import { NotificationSeverity } from '../modules/notifications/enums/notification-severity.enum';
import { UserEntity, UserRole } from '../modules/users/entities/user.entity';
import { runStandaloneSeed } from './seed.helper';

export async function seedNotifications(dataSource: DataSource, logger: Logger): Promise<NotificationEntity[]> {
  const notifRepo = dataSource.getRepository(NotificationEntity);

  // Tránh nhân bản thông báo mỗi khi server khởi động lại
  const existingCount = await notifRepo.count();
  if (existingCount > 0) {
    logger.log(`-> Đã có ${existingCount} thông báo trong hệ thống, bỏ qua seed trùng lặp.`);
    return [];
  }

  const userRepo = dataSource.getRepository(UserEntity);
  const users = await userRepo.find();

  if (!users.length) {
    logger.warn('Chưa có người dùng để seed Thông báo (Notifications)');
    return [];
  }

  const admin = users.find((u) => u.username === 'admin' || u.role === UserRole.ADMIN) || users[0];
  const now = Date.now();
  const ym = `${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const minMs = 60 * 1000;
  const hourMs = 3600 * 1000;

  const sampleNotifications = [
    {
      user_id: null,
      title: 'Cảnh báo hết hàng khẩn cấp',
      message: 'CPU Intel Core i7 14700K & AMD Ryzen 7 7800X3D đã hết sạch tồn kho trên toàn hệ thống. Vui lòng phê duyệt đơn PO nhập bổ sung!',
      type: NotificationType.OUT_OF_STOCK,
      severity: NotificationSeverity.DANGER,
      is_read: false,
      created_at: new Date(now - 15 * minMs),
    },
    {
      user_id: null,
      title: 'Điều chuyển liên kho hoàn tất hôm nay',
      message: `Phiếu điều chuyển #PDC-${ym}-007 từ Kho Tổng HCM sang Kho Chi nhánh Tân Bình đã cập nhật tồn kho thành công.`,
      type: NotificationType.STOCK_TRANSACTION,
      severity: NotificationSeverity.SUCCESS,
      is_read: false,
      created_at: new Date(now - 45 * minMs),
    },
    {
      user_id: null,
      title: 'Cảnh báo tồn kho tối thiểu',
      message: 'Card màn hình ASUS ROG Strix RTX 4070 Ti SUPER chỉ còn 3 chiếc (dưới ngưỡng an toàn 4).',
      type: NotificationType.LOW_STOCK,
      severity: NotificationSeverity.WARNING,
      is_read: false,
      created_at: new Date(now - 2 * hourMs),
    },
    {
      user_id: admin.id,
      title: `Đơn mua hàng PO-${ym}-007 đang chờ duyệt`,
      message: `Nhân viên kho vừa trình duyệt đơn #PO-${ym}-007 nhập bổ sung CPU tồn thấp. Vui lòng kiểm tra và phê duyệt.`,
      type: NotificationType.STOCK_TRANSACTION,
      severity: NotificationSeverity.INFO,
      is_read: false,
      created_at: new Date(now - 4 * hourMs),
    },
    {
      user_id: null,
      title: 'Phiên kiểm kê kho đang diễn ra',
      message: `Phiên kiểm kê #ST-${ym}-004 tại Kho Chi nhánh Cầu Giấy đang được thực hiện bởi đội ngũ thủ kho.`,
      type: NotificationType.SYSTEM,
      severity: NotificationSeverity.INFO,
      is_read: false,
      created_at: new Date(now - 5 * hourMs),
    },
    {
      user_id: null,
      title: 'Phiếu xuất kho bán sỉ thành công',
      message: `Phiếu xuất kho #PXK-${ym}-031 giao đại lý BK Tech đã được ghi nhận và trừ tồn kho tự động.`,
      type: NotificationType.STOCK_TRANSACTION,
      severity: NotificationSeverity.INFO,
      is_read: true,
      read_at: new Date(now - 1 * hourMs),
      created_at: new Date(now - 8 * hourMs),
    },
    {
      user_id: admin.id,
      title: `Đơn mua hàng PO-${ym}-006 đã được duyệt`,
      message: `Đơn đặt hàng #PO-${ym}-006 (Digiworld — Kho Chi nhánh Cầu Giấy) đã phê duyệt ngân sách thành công.`,
      type: NotificationType.STOCK_TRANSACTION,
      severity: NotificationSeverity.SUCCESS,
      is_read: true,
      read_at: new Date(now - 12 * hourMs),
      created_at: new Date(now - 24 * hourMs),
    },
    {
      user_id: null,
      title: 'Hoàn tất kiểm kê & cân bằng kho Đà Nẵng',
      message: `Phiên kiểm kê #ST-${ym}-003 tại Kho Trung chuyển Đà Nẵng đã chốt xong và tự sinh phiếu điều chỉnh tồn kho.`,
      type: NotificationType.SYSTEM,
      severity: NotificationSeverity.SUCCESS,
      is_read: true,
      read_at: new Date(now - 20 * hourMs),
      created_at: new Date(now - 48 * hourMs),
    },
    {
      user_id: admin.id,
      title: 'Sao lưu cơ sở dữ liệu định kỳ',
      message: 'Sao lưu tự động cơ sở dữ liệu PostgreSQL đã hoàn tất an toàn lúc 00:00.',
      type: NotificationType.SYSTEM,
      severity: NotificationSeverity.INFO,
      is_read: true,
      read_at: new Date(now - 30 * hourMs),
      created_at: new Date(now - 72 * hourMs),
    },
  ];

  const savedNotifs: NotificationEntity[] = [];

  for (const nData of sampleNotifications) {
    const notif = notifRepo.create(nData as unknown as NotificationEntity);
    const saved: any = await notifRepo.save(notif);
    await notifRepo.update(saved.id, { created_at: nData.created_at });
    savedNotifs.push(saved);
  }

  logger.log(`-> Đã tạo ${savedNotifs.length} thông báo mẫu thời gian thực (Notifications).`);
  return savedNotifs;
}

if (require.main === module) {
  runStandaloneSeed(seedNotifications, 'NotificationsSeed');
}

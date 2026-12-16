import { DataSource } from 'typeorm';
import { Logger } from '@nestjs/common';
import { AuditLogEntity } from '../modules/audit-logs/entities/audit-log.entity';
import { UserEntity, UserRole } from '../modules/users/entities/user.entity';
import { runStandaloneSeed } from './seed.helper';

export async function seedAuditLogs(dataSource: DataSource, logger: Logger): Promise<AuditLogEntity[]> {
  const auditRepo = dataSource.getRepository(AuditLogEntity);

  // Tránh nhân bản nhật ký mỗi khi server khởi động lại
  const existingCount = await auditRepo.count();
  if (existingCount > 0) {
    logger.log(`-> Đã có ${existingCount} bản ghi Nhật ký hệ thống, bỏ qua seed trùng lặp.`);
    return [];
  }

  const userRepo = dataSource.getRepository(UserEntity);
  const users = await userRepo.find();

  if (!users.length) {
    logger.warn('Chưa có người dùng để seed Nhật ký thao tác (Audit Logs)');
    return [];
  }

  const findU = (username: string, fallbackRole?: UserRole) =>
    users.find((u) => u.username === username) ||
    (fallbackRole ? users.find((u) => u.role === fallbackRole) : undefined) ||
    users[0];

  const admin = findU('admin', UserRole.ADMIN);
  const managerHn = findU('manager_hn', UserRole.MANAGER);
  const managerHcm = findU('manager_hcm', UserRole.MANAGER);
  const staffHn = findU('staff_hn01', UserRole.STAFF);
  const staffHcm = findU('staff_hcm01', UserRole.STAFF);
  const staffDn = findU('staff_dn01', UserRole.STAFF);

  const now = Date.now();
  const ym = `${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const dayMs = 24 * 3600 * 1000;
  const hourMs = 3600 * 1000;
  const minMs = 60 * 1000;

  const sampleLogs = [
    {
      user_id: admin.id,
      action: 'LOGIN',
      entity_name: 'Auth',
      entity_id: admin.id,
      details: { username: admin.username, method: 'JWT_LOGIN', status: 'SUCCESS' },
      ip_address: '103.142.26.18',
      created_at: new Date(now - 12 * dayMs),
    },
    {
      user_id: staffHn.id,
      action: 'CREATE_PURCHASE_ORDER',
      entity_name: 'PurchaseOrder',
      entity_id: `PO-${ym}-001`,
      details: { code: `PO-${ym}-001`, supplier: 'Synnex FPT', status: 'DRAFT' },
      ip_address: '192.168.1.105',
      created_at: new Date(now - 11 * dayMs),
    },
    {
      user_id: managerHn.id,
      action: 'APPROVE_PURCHASE_ORDER',
      entity_name: 'PurchaseOrder',
      entity_id: `PO-${ym}-001`,
      details: { code: `PO-${ym}-001`, status: 'APPROVED' },
      ip_address: '192.168.1.102',
      created_at: new Date(now - 10 * dayMs),
    },
    {
      user_id: staffHcm.id,
      action: 'RECEIVE_PURCHASE_ORDER',
      entity_name: 'PurchaseOrder',
      entity_id: `PO-${ym}-002`,
      details: { code: `PO-${ym}-002`, status: 'RECEIVED', warehouse: 'Kho Tổng Hồ Chí Minh (Tân Tạo)' },
      ip_address: '192.168.2.44',
      created_at: new Date(now - 9 * dayMs),
    },
    {
      user_id: managerHcm.id,
      action: 'STOCKTAKING_COMPLETE',
      entity_name: 'StocktakingSession',
      entity_id: `ST-${ym}-002`,
      details: { code: `ST-${ym}-002`, status: 'COMPLETED', diff_qty: 1 },
      ip_address: '192.168.2.20',
      created_at: new Date(now - 8 * dayMs),
    },
    {
      user_id: staffHn.id,
      action: 'CREATE_STOCK_IMPORT',
      entity_name: 'StockTransaction',
      entity_id: `PNK-${ym}-012`,
      details: { reference_no: `PNK-${ym}-012`, type: 'IMPORT', warehouse: 'Kho Tổng Hà Nội (Long Biên)' },
      ip_address: '192.168.1.105',
      created_at: new Date(now - 7 * dayMs),
    },
    {
      user_id: staffHcm.id,
      action: 'CREATE_STOCK_EXPORT',
      entity_name: 'StockTransaction',
      entity_id: `PXK-${ym}-015`,
      details: { reference_no: `PXK-${ym}-015`, type: 'EXPORT', customer: 'SaigonTech' },
      ip_address: '192.168.2.44',
      created_at: new Date(now - 6 * dayMs),
    },
    {
      user_id: managerHn.id,
      action: 'CREATE_STOCK_TRANSFER',
      entity_name: 'StockTransaction',
      entity_id: `PDC-${ym}-004`,
      details: { reference_no: `PDC-${ym}-004`, from: 'WH-HN-01', to: 'WH-HP-01' },
      ip_address: '192.168.1.102',
      created_at: new Date(now - 5 * dayMs),
    },
    {
      user_id: admin.id,
      action: 'EXPORT_EXCEL_INVENTORY',
      entity_name: 'ExcelReport',
      entity_id: 'INVENTORY_SNAPSHOT',
      details: { format: 'xlsx', warehouses: 'ALL', status: 'SUCCESS' },
      ip_address: '103.142.26.18',
      created_at: new Date(now - 4 * dayMs),
    },
    {
      user_id: managerHcm.id,
      action: 'APPROVE_PURCHASE_ORDER',
      entity_name: 'PurchaseOrder',
      entity_id: `PO-${ym}-004`,
      details: { code: `PO-${ym}-004`, status: 'ORDERED', supplier: 'Viễn Sơn' },
      ip_address: '192.168.2.20',
      created_at: new Date(now - 3 * dayMs),
    },
    {
      user_id: admin.id,
      action: 'STOCKTAKING_COMPLETE',
      entity_name: 'StocktakingSession',
      entity_id: `ST-${ym}-003`,
      details: { code: `ST-${ym}-003`, warehouse: 'Kho Trung chuyển Đà Nẵng', status: 'COMPLETED' },
      ip_address: '103.142.26.18',
      created_at: new Date(now - 2 * dayMs),
    },
    {
      user_id: staffDn.id,
      action: 'CREATE_STOCK_EXPORT',
      entity_name: 'StockTransaction',
      entity_id: `PXK-${ym}-024`,
      details: { reference_no: `PXK-${ym}-024`, type: 'EXPORT', customer: 'Công nghệ Miền Trung' },
      ip_address: '192.168.3.15',
      created_at: new Date(now - 1 * dayMs - 4 * hourMs),
    },
    {
      user_id: managerHn.id,
      action: 'APPROVE_PURCHASE_ORDER',
      entity_name: 'PurchaseOrder',
      entity_id: `PO-${ym}-006`,
      details: { code: `PO-${ym}-006`, status: 'APPROVED', warehouse: 'Kho Chi nhánh Cầu Giấy' },
      ip_address: '192.168.1.102',
      created_at: new Date(now - 1 * dayMs),
    },
    {
      user_id: staffHn.id,
      action: 'CREATE_PURCHASE_ORDER',
      entity_name: 'PurchaseOrder',
      entity_id: `PO-${ym}-007`,
      details: { code: `PO-${ym}-007`, status: 'PENDING_APPROVAL', note: 'Đặt gấp hàng chạm ngưỡng tồn thấp' },
      ip_address: '192.168.1.105',
      created_at: new Date(now - 10 * hourMs),
    },
    {
      user_id: managerHn.id,
      action: 'STOCKTAKING_START',
      entity_name: 'StocktakingSession',
      entity_id: `ST-${ym}-004`,
      details: { code: `ST-${ym}-004`, warehouse: 'Kho Chi nhánh Cầu Giấy', status: 'IN_PROGRESS' },
      ip_address: '192.168.1.102',
      created_at: new Date(now - 5 * hourMs),
    },
    {
      user_id: staffHcm.id,
      action: 'CREATE_STOCK_IMPORT',
      entity_name: 'StockTransaction',
      entity_id: `PNK-${ym}-022`,
      details: { reference_no: `PNK-${ym}-022`, type: 'IMPORT', warehouse: 'Kho Tổng Hồ Chí Minh (Tân Tạo)' },
      ip_address: '192.168.2.44',
      created_at: new Date(now - 3 * hourMs),
    },
    {
      user_id: staffHn.id,
      action: 'CREATE_STOCK_EXPORT',
      entity_name: 'StockTransaction',
      entity_id: `PXK-${ym}-031`,
      details: { reference_no: `PXK-${ym}-031`, type: 'EXPORT', customer: 'BK Tech' },
      ip_address: '192.168.1.105',
      created_at: new Date(now - 2 * hourMs),
    },
    {
      user_id: managerHcm.id,
      action: 'CREATE_STOCK_TRANSFER',
      entity_name: 'StockTransaction',
      entity_id: `PDC-${ym}-007`,
      details: { reference_no: `PDC-${ym}-007`, from: 'WH-HCM-01', to: 'WH-HCM-03' },
      ip_address: '192.168.2.20',
      created_at: new Date(now - 45 * minMs),
    },
    {
      user_id: admin.id,
      action: 'AI_ASSISTANT_QUERY',
      entity_name: 'Assistant',
      entity_id: 'GEMINI_2_5_FLASH',
      details: { prompt: 'Kiểm tra các mặt hàng đang hết hoặc chạm ngưỡng tồn tối thiểu toàn hệ thống' },
      ip_address: '103.142.26.18',
      created_at: new Date(now - 20 * minMs),
    },
    {
      user_id: admin.id,
      action: 'LOGIN',
      entity_name: 'Auth',
      entity_id: admin.id,
      details: { username: admin.username, method: 'JWT_LOGIN', status: 'SUCCESS' },
      ip_address: '103.142.26.18',
      created_at: new Date(now - 8 * minMs),
    },
  ];

  const savedLogs: AuditLogEntity[] = [];

  for (const logData of sampleLogs) {
    const log = auditRepo.create(logData);
    const saved = await auditRepo.save(log);
    await auditRepo.update(saved.id, { created_at: logData.created_at });
    savedLogs.push(saved);
  }

  logger.log(`-> Đã tạo ${savedLogs.length} bản ghi Nhật ký hệ thống (Audit Logs).`);
  return savedLogs;
}

if (require.main === module) {
  runStandaloneSeed(seedAuditLogs, 'AuditLogsSeed');
}

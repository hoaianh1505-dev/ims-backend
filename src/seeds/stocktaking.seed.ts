import { DataSource } from 'typeorm';
import { Logger } from '@nestjs/common';
import { StocktakingSessionEntity } from '../modules/stocktaking/entities/stocktaking-session.entity';
import { StocktakingItemEntity } from '../modules/stocktaking/entities/stocktaking-item.entity';
import { StocktakingStatus } from '../modules/stocktaking/enums/stocktaking-status.enum';
import { WarehouseEntity } from '../modules/warehouses/entities/warehouse.entity';
import { WarehouseLocationEntity } from '../modules/warehouses/entities/warehouse-location.entity';
import { UserEntity, UserRole } from '../modules/users/entities/user.entity';
import { ProductEntity } from '../modules/products/entities/product.entity';
import { StockTransactionEntity } from '../modules/stock-transactions/entities/stock-transaction.entity';
import { StockTransactionType } from '../modules/stock-transactions/enums/stock-transaction-type.enum';
import { runStandaloneSeed } from './seed.helper';

export async function seedStocktaking(dataSource: DataSource, logger: Logger): Promise<StocktakingSessionEntity[]> {
  const sessionRepo = dataSource.getRepository(StocktakingSessionEntity);
  const itemRepo = dataSource.getRepository(StocktakingItemEntity);
  const warehouseRepo = dataSource.getRepository(WarehouseEntity);
  const locationRepo = dataSource.getRepository(WarehouseLocationEntity);
  const userRepo = dataSource.getRepository(UserEntity);
  const productRepo = dataSource.getRepository(ProductEntity);
  const txRepo = dataSource.getRepository(StockTransactionEntity);

  const warehouses = await warehouseRepo.find({ order: { code: 'ASC' } });
  const locations = await locationRepo.find();
  const users = await userRepo.find();
  const products = await productRepo.find({ order: { sku: 'ASC' } });
  const adjTxs = await txRepo.find({
    where: { type: StockTransactionType.ADJUSTMENT },
    order: { created_at: 'ASC' },
  });

  if (!warehouses.length || !users.length || !products.length) {
    logger.warn('Chưa đủ dữ liệu Kho, User hoặc Sản phẩm để seed Kiểm kê kho');
    return [];
  }

  const now = new Date();
  const monthLabel = `${now.getMonth() + 1}/${now.getFullYear()}`;
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const dayMs = 24 * 3600 * 1000;

  const adminUser = users.find((u) => u.username === 'admin' || u.role === UserRole.ADMIN) || users[0];
  const managerHn = users.find((u) => u.username === 'manager_hn') || adminUser;
  const managerHcm = users.find((u) => u.username === 'manager_hcm') || adminUser;

  const getProd = (i: number) => products[i % products.length];
  const getLoc = (whId: string, idx: number) => {
    const arr = locations.filter((l) => l.warehouse_id === whId);
    return arr.length ? arr[idx % arr.length].id : null;
  };

  const makeItem = (pIdx: number, whId: string, sysQty: number, countedQty: number | null, note: string | null) => {
    const prod = getProd(pIdx);
    const unitCost = Number(prod.cost_price || 0);
    const diff = countedQty !== null ? countedQty - sysQty : 0;
    return {
      product_id: prod.id,
      location_id: getLoc(whId, pIdx),
      system_quantity: sysQty,
      counted_quantity: countedQty,
      diff_quantity: diff,
      unit_cost: unitCost,
      diff_amount: diff * unitCost,
      note,
    };
  };

  const wh0 = warehouses[0];
  const wh1 = warehouses[1 % warehouses.length];
  const wh3 = warehouses[3 % warehouses.length];
  const wh6 = warehouses[6 % warehouses.length];
  const wh7 = warehouses[7 % warehouses.length];

  const sampleSessions = [
    {
      code: `ST-${ym}-001`,
      title: `Kiểm kê định kỳ tháng ${monthLabel} — ${wh0.name}`,
      warehouse_id: wh0.id,
      status: StocktakingStatus.COMPLETED,
      created_by_user_id: adminUser.id,
      completed_by_user_id: managerHn.id,
      created_at: new Date(now.getTime() - 18 * dayMs),
      completed_at: new Date(now.getTime() - 18 * dayMs + 4 * 3600 * 1000),
      adjustment_transaction_id: adjTxs[0]?.id || null,
      note: 'Đã hoàn tất kiểm đếm toàn bộ khu vực CPU, RAM và Màn hình. Cân bằng tồn kho xong.',
      items: [
        makeItem(6, wh0.id, 44, 46, 'Dư 2 chiếc do lô hàng bảo hành trả về chưa nhập sổ'),
        makeItem(7, wh0.id, 52, 52, 'Khớp 100% số liệu hệ thống'),
        makeItem(8, wh0.id, 30, 29, 'Thiếu 1 chiếc — đã lập biên bản đối soát'),
      ],
    },
    {
      code: `ST-${ym}-002`,
      title: `Kiểm kê đột xuất khu vực ngoại vi — ${wh3.name}`,
      warehouse_id: wh3.id,
      status: StocktakingStatus.COMPLETED,
      created_by_user_id: managerHcm.id,
      completed_by_user_id: managerHcm.id,
      created_at: new Date(now.getTime() - 9 * dayMs),
      completed_at: new Date(now.getTime() - 9 * dayMs + 3 * 3600 * 1000),
      adjustment_transaction_id: adjTxs[1]?.id || null,
      note: 'Kiểm kê đột xuất khoang K2 & K3, chênh lệch nhỏ đã tự động sinh phiếu điều chỉnh.',
      items: [
        makeItem(10, wh3.id, 38, 39, 'Thừa 1 đơn vị tại kệ K2'),
        makeItem(12, wh3.id, 65, 65, 'Khớp số liệu'),
        makeItem(17, wh3.id, 48, 48, 'Khớp số liệu'),
      ],
    },
    {
      code: `ST-${ym}-003`,
      title: `Kiểm kê đối soát cuối tuần — ${wh6.name}`,
      warehouse_id: wh6.id,
      status: StocktakingStatus.COMPLETED,
      created_by_user_id: adminUser.id,
      completed_by_user_id: adminUser.id,
      created_at: new Date(now.getTime() - 2 * dayMs),
      completed_at: new Date(now.getTime() - 2 * dayMs + 5 * 3600 * 1000),
      adjustment_transaction_id: adjTxs[2]?.id || null,
      note: 'Hoàn tất kiểm kê định kỳ Miền Trung, cập nhật khớp tồn kho thực tế.',
      items: [
        makeItem(14, wh6.id, 25, 28, 'Dư 3 sản phẩm từ chuyến điều chuyển HCM'),
        makeItem(16, wh6.id, 20, 20, 'Khớp số liệu'),
      ],
    },
    {
      code: `ST-${ym}-004`,
      title: `Kiểm kê hiện trường tháng ${monthLabel} — ${wh1.name}`,
      warehouse_id: wh1.id,
      status: StocktakingStatus.IN_PROGRESS,
      created_by_user_id: managerHn.id,
      completed_by_user_id: null,
      created_at: new Date(now.getTime() - 5 * 3600 * 1000),
      completed_at: null,
      adjustment_transaction_id: null,
      note: 'Nhân viên kho đang quét mã vạch kiểm đếm thực tế tại kệ CG-01 và CG-02.',
      items: [
        makeItem(11, wh1.id, 24, 24, 'Đã đếm xong kệ CG-01'),
        makeItem(13, wh1.id, 18, 17, 'Chênh lệch -1 đang kiểm tra lại phiếu xuất hôm nay'),
        makeItem(15, wh1.id, 15, null, 'Chờ kiểm đếm'),
      ],
    },
    {
      code: `ST-${ym}-005`,
      title: `Kiểm kê nháp khu vực cảng — ${wh7.name}`,
      warehouse_id: wh7.id,
      status: StocktakingStatus.CANCELLED,
      created_by_user_id: managerHn.id,
      completed_by_user_id: null,
      created_at: new Date(now.getTime() - 6 * dayMs),
      completed_at: null,
      adjustment_transaction_id: null,
      note: 'Tạm hủy do trùng lịch nhập container đường biển, dời sang tuần sau.',
      items: [
        makeItem(21, wh7.id, 14, null, null),
      ],
    },
  ];

  const savedSessions: StocktakingSessionEntity[] = [];

  for (const sData of sampleSessions) {
    let session = await sessionRepo.findOne({ where: { code: sData.code } });

    if (!session) {
      const totalSys = sData.items.reduce((sum, it) => sum + it.system_quantity, 0);
      const totalCount = sData.items.reduce((sum, it) => sum + (it.counted_quantity ?? it.system_quantity), 0);
      const totalDiff = sData.items.reduce((sum, it) => sum + it.diff_quantity, 0);
      const totalDiffAmount = sData.items.reduce((sum, it) => sum + it.diff_amount, 0);

      session = sessionRepo.create({
        code: sData.code,
        title: sData.title,
        warehouse_id: sData.warehouse_id,
        status: sData.status,
        created_by_user_id: sData.created_by_user_id,
        completed_by_user_id: sData.completed_by_user_id,
        completed_at: sData.completed_at,
        adjustment_transaction_id: sData.adjustment_transaction_id,
        total_system_quantity: totalSys,
        total_counted_quantity: totalCount,
        total_diff_quantity: totalDiff,
        total_diff_amount: totalDiffAmount,
        note: sData.note,
        created_at: sData.created_at,
      });
      session = await sessionRepo.save(session);
      await sessionRepo.update(session.id, { created_at: sData.created_at });

      for (const itemData of sData.items) {
        const item = itemRepo.create({
          session_id: session.id,
          product_id: itemData.product_id,
          location_id: itemData.location_id,
          system_quantity: itemData.system_quantity,
          counted_quantity: itemData.counted_quantity,
          diff_quantity: itemData.diff_quantity,
          unit_cost: itemData.unit_cost,
          diff_amount: itemData.diff_amount,
          note: itemData.note,
        });
        await itemRepo.save(item);
      }
    }
    savedSessions.push(session);
  }

  logger.log(`Tổng cộng: ${savedSessions.length} Phiên kiểm kê kho đã sẵn sàng.`);
  return savedSessions;
}

if (require.main === module) {
  runStandaloneSeed(seedStocktaking, 'StocktakingSeed');
}

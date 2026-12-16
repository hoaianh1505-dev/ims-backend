import { DataSource, IsNull } from 'typeorm';
import { Logger } from '@nestjs/common';
import { InventoryEntity } from '../modules/inventory/entities/inventory.entity';
import { ProductEntity } from '../modules/products/entities/product.entity';
import { WarehouseEntity } from '../modules/warehouses/entities/warehouse.entity';
import { WarehouseLocationEntity } from '../modules/warehouses/entities/warehouse-location.entity';
import { runStandaloneSeed } from './seed.helper';

export async function seedInventory(
  dataSource: DataSource,
  logger: Logger,
): Promise<InventoryEntity[]> {
  const inventoryRepo = dataSource.getRepository(InventoryEntity);
  const productRepo = dataSource.getRepository(ProductEntity);
  const warehouseRepo = dataSource.getRepository(WarehouseEntity);
  const locationRepo = dataSource.getRepository(WarehouseLocationEntity);

  const products = await productRepo.find({ order: { sku: 'ASC' } });
  const warehouses = await warehouseRepo.find({ order: { code: 'ASC' } });
  const locations = await locationRepo.find();

  if (products.length === 0 || warehouses.length === 0) {
    logger.warn('Chưa có dữ liệu sản phẩm hoặc kho hàng để seed tồn kho.');
    return [];
  }

  const byCode = (code: string, fallbackIdx = 0) =>
    warehouses.find((w) => w.code === code) || warehouses[fallbackIdx % warehouses.length];

  const whHn1 = byCode('WH-HN-01', 0);
  const whHn2 = byCode('WH-HN-02', 1);
  const whHn3 = byCode('WH-HN-03', 2);
  const whHcm1 = byCode('WH-HCM-01', 3);
  const whHcm2 = byCode('WH-HCM-02', 4);
  const whHcm3 = byCode('WH-HCM-03', 5);
  const whDn = byCode('WH-DN-01', 6);
  const whHp = byCode('WH-HP-01', 7);
  const whCt = byCode('WH-CT-01', 8);

  const locationsByWh = new Map<string, WarehouseLocationEntity[]>();
  for (const loc of locations) {
    const arr = locationsByWh.get(loc.warehouse_id) || [];
    arr.push(loc);
    locationsByWh.set(loc.warehouse_id, arr);
  }

  const pickLoc = (whId: string, idx: number): string | null => {
    const arr = locationsByWh.get(whId);
    if (!arr || arr.length === 0) return null;
    return arr[idx % arr.length].id;
  };

  const savedInventory: InventoryEntity[] = [];

  for (let i = 0; i < products.length; i++) {
    const prod = products[i];
    const threshold = Math.max(4, Number(prod.low_stock_threshold || 10));

    // Phân bổ 3 kịch bản thực tế cho Dashboard KPI & Cảnh báo tồn thấp:
    // - 2 sản phẩm đầu: Hết hàng (OUT_OF_STOCK = 0)
    // - 4 sản phẩm tiếp theo: Sắp hết hàng (LOW_STOCK <= threshold)
    // - Các sản phẩm còn lại: Đủ hàng phân bổ đều qua cả 9 kho toàn quốc
    const isOutOfStock = i === 0 || i === 1;
    const isLowStock = i >= 2 && i <= 5;

    const configs: Array<{ wh: WarehouseEntity; qty: number }> = isOutOfStock
      ? [
          { wh: whHn1, qty: 0 },
          { wh: whHcm1, qty: 0 },
          { wh: whDn, qty: 0 },
        ]
      : isLowStock
        ? [
            { wh: whHn1, qty: Math.max(1, Math.min(2, threshold - 2)) },
            { wh: whHcm1, qty: 1 },
            { wh: whDn, qty: 0 },
          ]
        : [
            { wh: whHn1, qty: 38 + ((i * 11) % 64) },
            { wh: whHn2, qty: 10 + ((i * 5) % 24) },
            { wh: whHn3, qty: 6 + ((i * 3) % 16) },
            { wh: whHcm1, qty: 34 + ((i * 9) % 58) },
            { wh: whHcm2, qty: 9 + ((i * 4) % 22) },
            { wh: whHcm3, qty: 7 + ((i * 3) % 18) },
            { wh: whDn, qty: 12 + ((i * 7) % 28) },
            { wh: whHp, qty: 8 + ((i * 5) % 20) },
            { wh: whCt, qty: 6 + ((i * 4) % 17) },
          ];

    for (const cfg of configs) {
      if (!cfg.wh) continue;
      const locId = pickLoc(cfg.wh.id, i);

      let inv = await inventoryRepo.findOne({
        where: {
          warehouse_id: cfg.wh.id,
          location_id: locId ? locId : IsNull(),
          product_id: prod.id,
        },
      });

      if (!inv) {
        inv = inventoryRepo.create({
          warehouse_id: cfg.wh.id,
          location_id: locId,
          product_id: prod.id,
          quantity: cfg.qty,
        });
      } else {
        inv.quantity = cfg.qty;
      }
      await inventoryRepo.save(inv);
      savedInventory.push(inv);
    }
  }

  logger.log(
    `Tổng cộng: ${savedInventory.length} bản ghi tồn kho được phân bổ chi tiết qua ${warehouses.length} kho hàng.`,
  );
  return savedInventory;
}

if (require.main === module) {
  runStandaloneSeed(seedInventory, 'InventorySeed');
}

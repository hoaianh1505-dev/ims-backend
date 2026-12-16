import { DataSource } from 'typeorm';
import { Logger } from '@nestjs/common';
import { PurchaseOrderEntity } from '../modules/purchase-orders/entities/purchase-order.entity';
import { PurchaseOrderItemEntity } from '../modules/purchase-orders/entities/purchase-order-item.entity';
import { PurchaseOrderStatus } from '../modules/purchase-orders/enums/purchase-order-status.enum';
import { SupplierEntity } from '../modules/suppliers/entities/supplier.entity';
import { WarehouseEntity } from '../modules/warehouses/entities/warehouse.entity';
import { UserEntity, UserRole } from '../modules/users/entities/user.entity';
import { ProductEntity } from '../modules/products/entities/product.entity';
import { StockTransactionEntity } from '../modules/stock-transactions/entities/stock-transaction.entity';
import { StockTransactionType } from '../modules/stock-transactions/enums/stock-transaction-type.enum';
import { runStandaloneSeed } from './seed.helper';

export async function seedPurchaseOrders(dataSource: DataSource, logger: Logger): Promise<PurchaseOrderEntity[]> {
  const poRepo = dataSource.getRepository(PurchaseOrderEntity);
  const poItemRepo = dataSource.getRepository(PurchaseOrderItemEntity);
  const supplierRepo = dataSource.getRepository(SupplierEntity);
  const warehouseRepo = dataSource.getRepository(WarehouseEntity);
  const userRepo = dataSource.getRepository(UserEntity);
  const productRepo = dataSource.getRepository(ProductEntity);
  const txRepo = dataSource.getRepository(StockTransactionEntity);

  const suppliers = await supplierRepo.find({ order: { code: 'ASC' } });
  const warehouses = await warehouseRepo.find({ order: { code: 'ASC' } });
  const users = await userRepo.find();
  const products = await productRepo.find({ order: { sku: 'ASC' } });
  const importTxs = await txRepo.find({
    where: { type: StockTransactionType.IMPORT },
    order: { created_at: 'DESC' },
  });

  if (!suppliers.length || !warehouses.length || !users.length || !products.length) {
    logger.warn('Chưa đủ dữ liệu NCC, Kho, User hoặc Sản phẩm để seed Đơn mua hàng (PO)');
    return [];
  }

  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const dayMs = 24 * 3600 * 1000;

  const adminUser = users.find((u) => u.username === 'admin' || u.role === UserRole.ADMIN) || users[0];
  const managerHn = users.find((u) => u.username === 'manager_hn') || adminUser;
  const managerHcm = users.find((u) => u.username === 'manager_hcm') || adminUser;
  const staffHn = users.find((u) => u.username === 'staff_hn01') || managerHn;
  const staffHcm = users.find((u) => u.username === 'staff_hcm01') || managerHcm;

  const samplePOs = [
    {
      code: `PO-${ym}-001`,
      supplier_id: suppliers[0].id,
      warehouse_id: warehouses[0].id,
      status: PurchaseOrderStatus.RECEIVED,
      created_by_user_id: staffHn.id,
      approved_by_user_id: managerHn.id,
      approved_at: new Date(now.getTime() - 18 * dayMs),
      expected_delivery_date: new Date(now.getTime() - 15 * dayMs),
      created_at: new Date(now.getTime() - 19 * dayMs),
      import_transaction_id: importTxs[4]?.id || null,
      note: 'Nhập lô CPU Intel & RAM DDR5 phục vụ hợp đồng máy trạm doanh nghiệp',
      items: [
        { product_id: products[0].id, quantity: 25, unit_price: products[0].cost_price || 9200000 },
        { product_id: products[5 % products.length].id, quantity: 40, unit_price: products[5 % products.length].cost_price || 2600000 },
      ],
    },
    {
      code: `PO-${ym}-002`,
      supplier_id: suppliers[1 % suppliers.length].id,
      warehouse_id: warehouses[3 % warehouses.length].id,
      status: PurchaseOrderStatus.RECEIVED,
      created_by_user_id: staffHcm.id,
      approved_by_user_id: managerHcm.id,
      approved_at: new Date(now.getTime() - 12 * dayMs),
      expected_delivery_date: new Date(now.getTime() - 9 * dayMs),
      created_at: new Date(now.getTime() - 13 * dayMs),
      import_transaction_id: importTxs[2]?.id || null,
      note: 'Nhập bổ sung màn hình đồ họa & chuột văn phòng cao cấp cho Kho Tổng HCM',
      items: [
        { product_id: products[8 % products.length].id, quantity: 30, unit_price: products[8 % products.length].cost_price || 10800000 },
        { product_id: products[12 % products.length].id, quantity: 60, unit_price: products[12 % products.length].cost_price || 1850000 },
      ],
    },
    {
      code: `PO-${ym}-003`,
      supplier_id: suppliers[2 % suppliers.length].id,
      warehouse_id: warehouses[0].id,
      status: PurchaseOrderStatus.RECEIVED,
      created_by_user_id: managerHn.id,
      approved_by_user_id: adminUser.id,
      approved_at: new Date(now.getTime() - 6 * dayMs),
      expected_delivery_date: new Date(now.getTime() - 3 * dayMs),
      created_at: new Date(now.getTime() - 7 * dayMs),
      import_transaction_id: importTxs[0]?.id || null,
      note: 'Nhập lô SSD Samsung 990 PRO & thiết bị mạng Wi-Fi 6 đã nghiệm thu đủ',
      items: [
        { product_id: products[17 % products.length].id, quantity: 80, unit_price: products[17 % products.length].cost_price || 2150000 },
        { product_id: products[21 % products.length].id, quantity: 35, unit_price: products[21 % products.length].cost_price || 1950000 },
      ],
    },
    {
      code: `PO-${ym}-004`,
      supplier_id: suppliers[3 % suppliers.length].id,
      warehouse_id: warehouses[3 % warehouses.length].id,
      status: PurchaseOrderStatus.ORDERED,
      created_by_user_id: managerHcm.id,
      approved_by_user_id: adminUser.id,
      approved_at: new Date(now.getTime() - 3 * dayMs),
      expected_delivery_date: new Date(now.getTime() + 2 * dayMs),
      created_at: new Date(now.getTime() - 4 * dayMs),
      import_transaction_id: null,
      note: 'Đã đặt hàng NCC — lô VGA RTX 4070 Ti SUPER đang trên đường vận chuyển',
      items: [
        { product_id: products[2 % products.length].id, quantity: 15, unit_price: products[2 % products.length].cost_price || 23500000 },
        { product_id: products[3 % products.length].id, quantity: 25, unit_price: products[3 % products.length].cost_price || 7100000 },
      ],
    },
    {
      code: `PO-${ym}-005`,
      supplier_id: suppliers[0].id,
      warehouse_id: warehouses[6 % warehouses.length].id,
      status: PurchaseOrderStatus.ORDERED,
      created_by_user_id: staffHn.id,
      approved_by_user_id: managerHn.id,
      approved_at: new Date(now.getTime() - 2 * dayMs),
      expected_delivery_date: new Date(now.getTime() + 3 * dayMs),
      created_at: new Date(now.getTime() - 3 * dayMs),
      import_transaction_id: null,
      note: 'Đơn nhập bổ sung bàn phím cơ & tai nghe cho Kho Trung chuyển Đà Nẵng',
      items: [
        { product_id: products[13 % products.length].id, quantity: 40, unit_price: products[13 % products.length].cost_price || 1650000 },
        { product_id: products[15 % products.length].id, quantity: 30, unit_price: products[15 % products.length].cost_price || 1450000 },
      ],
    },
    {
      code: `PO-${ym}-006`,
      supplier_id: suppliers[1 % suppliers.length].id,
      warehouse_id: warehouses[1 % warehouses.length].id,
      status: PurchaseOrderStatus.APPROVED,
      created_by_user_id: managerHn.id,
      approved_by_user_id: adminUser.id,
      approved_at: new Date(now.getTime() - 1 * dayMs),
      expected_delivery_date: new Date(now.getTime() + 4 * dayMs),
      created_at: new Date(now.getTime() - 2 * dayMs),
      import_transaction_id: null,
      note: 'Đã phê duyệt ngân sách nhập bổ sung màn hình LG UltraGear & thiết bị hội nghị',
      items: [
        { product_id: products[9 % products.length].id, quantity: 20, unit_price: products[9 % products.length].cost_price || 6850000 },
        { product_id: products[16 % products.length].id, quantity: 25, unit_price: products[16 % products.length].cost_price || 3150000 },
      ],
    },
    {
      code: `PO-${ym}-007`,
      supplier_id: suppliers[2 % suppliers.length].id,
      warehouse_id: warehouses[0].id,
      status: PurchaseOrderStatus.PENDING_APPROVAL,
      created_by_user_id: staffHn.id,
      approved_by_user_id: null,
      approved_at: null,
      expected_delivery_date: new Date(now.getTime() + 5 * dayMs),
      created_at: new Date(now.getTime() - 10 * 3600 * 1000),
      import_transaction_id: null,
      note: 'Đơn nhập khẩn cấp các mặt hàng đang hết tồn kho (CPU Core i7 & Ryzen 7)',
      items: [
        { product_id: products[0].id, quantity: 30, unit_price: products[0].cost_price || 9200000 },
        { product_id: products[1 % products.length].id, quantity: 25, unit_price: products[1 % products.length].cost_price || 8800000 },
      ],
    },
    {
      code: `PO-${ym}-008`,
      supplier_id: suppliers[3 % suppliers.length].id,
      warehouse_id: warehouses[4 % warehouses.length].id,
      status: PurchaseOrderStatus.PENDING_APPROVAL,
      created_by_user_id: staffHcm.id,
      approved_by_user_id: null,
      approved_at: null,
      expected_delivery_date: new Date(now.getTime() + 6 * dayMs),
      created_at: new Date(now.getTime() - 4 * 3600 * 1000),
      import_transaction_id: null,
      note: 'Trình duyệt nhập thêm ổ cứng SSD NVMe 2TB và nguồn máy tính cho chi nhánh Q1',
      items: [
        { product_id: products[18 % products.length].id, quantity: 35, unit_price: products[18 % products.length].cost_price || 3800000 },
      ],
    },
    {
      code: `PO-${ym}-009`,
      supplier_id: suppliers[0].id,
      warehouse_id: warehouses[7 % warehouses.length].id,
      status: PurchaseOrderStatus.DRAFT,
      created_by_user_id: managerHn.id,
      approved_by_user_id: null,
      approved_at: null,
      expected_delivery_date: new Date(now.getTime() + 10 * dayMs),
      created_at: new Date(now.getTime() - 2 * 3600 * 1000),
      import_transaction_id: null,
      note: 'Bản nháp dự trù phụ kiện & cáp kết nối cho Kho Chi nhánh Hải Phòng',
      items: [
        { product_id: products[24 % products.length].id, quantity: 100, unit_price: products[24 % products.length].cost_price || 185000 },
        { product_id: products[25 % products.length].id, quantity: 40, unit_price: products[25 % products.length].cost_price || 980000 },
      ],
    },
    {
      code: `PO-${ym}-010`,
      supplier_id: suppliers[2 % suppliers.length].id,
      warehouse_id: warehouses[2 % warehouses.length].id,
      status: PurchaseOrderStatus.CANCELLED,
      created_by_user_id: staffHn.id,
      approved_by_user_id: null,
      approved_at: null,
      expected_delivery_date: new Date(now.getTime() - 5 * dayMs),
      created_at: new Date(now.getTime() - 10 * dayMs),
      import_transaction_id: null,
      note: 'Đã hủy do nhà cung cấp điều chỉnh báo giá và chuyển sang đặt từ Synnex FPT',
      items: [
        { product_id: products[4 % products.length].id, quantity: 10, unit_price: products[4 % products.length].cost_price || 14200000 },
      ],
    },
  ];

  const savedPOs: PurchaseOrderEntity[] = [];

  for (const poData of samplePOs) {
    let po = await poRepo.findOne({ where: { code: poData.code } });
    const totalAmount = poData.items.reduce((sum, item) => sum + item.quantity * Number(item.unit_price), 0);

    if (!po) {
      po = poRepo.create({
        code: poData.code,
        supplier_id: poData.supplier_id,
        warehouse_id: poData.warehouse_id,
        status: poData.status,
        created_by_user_id: poData.created_by_user_id,
        approved_by_user_id: poData.approved_by_user_id,
        approved_at: poData.approved_at,
        expected_delivery_date: poData.expected_delivery_date,
        import_transaction_id: poData.import_transaction_id,
        total_amount: totalAmount,
        note: poData.note,
        created_at: poData.created_at,
      });
      po = await poRepo.save(po);
      await poRepo.update(po.id, { created_at: poData.created_at });

      for (const itemData of poData.items) {
        const item = poItemRepo.create({
          purchase_order_id: po.id,
          product_id: itemData.product_id,
          quantity: itemData.quantity,
          unit_price: Number(itemData.unit_price),
          total_price: itemData.quantity * Number(itemData.unit_price),
        });
        await poItemRepo.save(item);
      }
    }
    savedPOs.push(po);
  }

  logger.log(`Tổng cộng: ${savedPOs.length} Đơn mua hàng (PO) đủ 6 trạng thái đã sẵn sàng.`);
  return savedPOs;
}

if (require.main === module) {
  runStandaloneSeed(seedPurchaseOrders, 'PurchaseOrdersSeed');
}

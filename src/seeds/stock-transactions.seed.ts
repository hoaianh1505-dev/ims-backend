import { DataSource } from 'typeorm';
import { Logger } from '@nestjs/common';
import { StockTransactionEntity } from '../modules/stock-transactions/entities/stock-transaction.entity';
import { StockTransactionItemEntity } from '../modules/stock-transactions/entities/stock-transaction-item.entity';
import { StockTransactionType } from '../modules/stock-transactions/enums/stock-transaction-type.enum';
import { ProductEntity } from '../modules/products/entities/product.entity';
import { WarehouseEntity } from '../modules/warehouses/entities/warehouse.entity';
import { WarehouseLocationEntity } from '../modules/warehouses/entities/warehouse-location.entity';
import { SupplierEntity } from '../modules/suppliers/entities/supplier.entity';
import { CustomerEntity } from '../modules/customers/entities/customer.entity';
import { UserEntity } from '../modules/users/entities/user.entity';
import { runStandaloneSeed } from './seed.helper';

function daysAgoAt(daysAgo: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  // Giữ giờ trong quá khứ nếu là ngày hôm nay để không bị timestamp tương lai
  if (daysAgo === 0) {
    const now = new Date();
    const target = new Date(now.getTime() - (hour * 60 + minute) * 60 * 1000);
    return target;
  }
  d.setHours(hour, minute, 0, 0);
  return d;
}

export async function seedStockTransactions(
  dataSource: DataSource,
  logger: Logger,
): Promise<StockTransactionEntity[]> {
  const txRepo = dataSource.getRepository(StockTransactionEntity);
  const itemRepo = dataSource.getRepository(StockTransactionItemEntity);
  const productRepo = dataSource.getRepository(ProductEntity);
  const warehouseRepo = dataSource.getRepository(WarehouseEntity);
  const locationRepo = dataSource.getRepository(WarehouseLocationEntity);
  const supplierRepo = dataSource.getRepository(SupplierEntity);
  const customerRepo = dataSource.getRepository(CustomerEntity);
  const userRepo = dataSource.getRepository(UserEntity);

  const products = await productRepo.find({ order: { sku: 'ASC' } });
  const warehouses = await warehouseRepo.find({ order: { code: 'ASC' } });
  const locations = await locationRepo.find();
  const suppliers = await supplierRepo.find({ order: { code: 'ASC' } });
  const customers = await customerRepo.find({ order: { code: 'ASC' } });
  const users = await userRepo.find();

  if (products.length === 0 || warehouses.length === 0) {
    logger.warn('Chưa có dữ liệu sản phẩm hoặc kho để tạo giao dịch kho.');
    return [];
  }

  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;

  const findUser = (username: string) =>
    users.find((u) => u.username === username) || users[0];
  const admin = findUser('admin');
  const managerHn = findUser('manager_hn');
  const managerHcm = findUser('manager_hcm');
  const staffHn1 = findUser('staff_hn01');
  const staffHn2 = findUser('staff_hn02');
  const staffHcm1 = findUser('staff_hcm01');
  const staffDn1 = findUser('staff_dn01');
  const operators = [admin, managerHn, managerHcm, staffHn1, staffHn2, staffHcm1, staffDn1];

  const byWhCode = (code: string, fallback = 0) =>
    warehouses.find((w) => w.code === code) || warehouses[fallback % warehouses.length];
  const whHn1 = byWhCode('WH-HN-01', 0);
  const whHn2 = byWhCode('WH-HN-02', 1);
  const whHn3 = byWhCode('WH-HN-03', 2);
  const whHcm1 = byWhCode('WH-HCM-01', 3);
  const whHcm2 = byWhCode('WH-HCM-02', 4);
  const whHcm3 = byWhCode('WH-HCM-03', 5);
  const whDn = byWhCode('WH-DN-01', 6);
  const whHp = byWhCode('WH-HP-01', 7);
  const whCt = byWhCode('WH-CT-01', 8);
  const activeWhs = [whHn1, whHcm1, whDn, whHn2, whHcm2, whHp, whCt, whHn3, whHcm3];

  const locMap = new Map<string, WarehouseLocationEntity[]>();
  for (const loc of locations) {
    const arr = locMap.get(loc.warehouse_id) || [];
    arr.push(loc);
    locMap.set(loc.warehouse_id, arr);
  }
  const getLocId = (whId: string, idx: number): string | null => {
    const arr = locMap.get(whId);
    return arr && arr.length > 0 ? arr[idx % arr.length].id : null;
  };

  const getProd = (idx: number) => products[idx % products.length];
  const getSup = (idx: number) => suppliers[idx % suppliers.length];
  const getCus = (idx: number) => customers[idx % customers.length];

  interface SeedTxSpec {
    reference_no: string;
    type: StockTransactionType;
    warehouse: WarehouseEntity;
    targetWarehouse?: WarehouseEntity | null;
    supplier?: SupplierEntity | null;
    customer?: CustomerEntity | null;
    creator: UserEntity;
    createdAt: Date;
    note: string;
    items: Array<{ product: ProductEntity; qty: number; price: number; counted?: number | null }>;
  }

  const txSpecs: SeedTxSpec[] = [];
  let importSeq = 1;
  let exportSeq = 1;
  let transferSeq = 1;
  let adjustSeq = 1;

  const pad = (n: number) => String(n).padStart(3, '0');

  const importNotes = [
    'Nhập lô hàng linh kiện chính hãng theo hợp đồng cung ứng định kỳ',
    'Nhập bổ sung hàng bán chạy phục vụ đơn dự án doanh nghiệp',
    'Nhập kho đợt mới từ nhà phân phối ủy quyền (đã kiểm định tem bảo hành)',
    'Nhập dự phòng tồn kho mùa cao điểm tại kho tổng khu vực',
    'Nghiệm thu đơn đặt hàng nhà cung cấp & phân loại vào kệ tiêu chuẩn',
    'Nhập bổ sung thiết bị ngoại vi, màn hình và ổ cứng tốc độ cao',
  ];

  const exportNotes = [
    'Xuất bán sỉ cho đại lý phân phối theo đơn đặt hàng đã xác nhận',
    'Xuất giao hàng hợp đồng trang bị văn phòng & phòng máy trạm',
    'Xuất đơn giao nhanh nội thành cho khách hàng doanh nghiệp',
    'Xuất hàng trưng bày & bán lẻ cho chuỗi cửa hàng đối tác',
    'Xuất lô thiết bị mạng và lưu trữ phục vụ triển khai hạ tầng khách hàng',
    'Xuất kho giao đơn sỉ định kỳ — đã đối chiếu mã vạch EAN-13',
  ];

  // 1) Tạo chuỗi giao dịch trải đều 29 ngày qua -> Hôm nay (biểu đồ 7d & 30d sinh động, có nhịp tăng giảm tự nhiên)
  // Mỗi ngày trong 14 ngày gần nhất đều có cả Nhập hoặc Xuất, cộng thêm nhịp 15..29 ngày trước
  const scheduleDays: Array<{
    daysAgo: number;
    importWave: number; // 0 = không nhập, 1..2 = số phiếu nhập
    exportWave: number; // 0..2 = số phiếu xuất
    transfer?: [WarehouseEntity, WarehouseEntity, string];
  }> = [
    { daysAgo: 29, importWave: 1, exportWave: 1 },
    { daysAgo: 27, importWave: 1, exportWave: 1 },
    { daysAgo: 25, importWave: 0, exportWave: 2 },
    { daysAgo: 23, importWave: 1, exportWave: 1, transfer: [whHn1, whHn2, 'Điều chuyển bổ sung phụ kiện từ Kho Tổng Hà Nội sang Chi nhánh Cầu Giấy'] },
    { daysAgo: 21, importWave: 1, exportWave: 1 },
    { daysAgo: 19, importWave: 0, exportWave: 1 },
    { daysAgo: 17, importWave: 1, exportWave: 2 },
    { daysAgo: 15, importWave: 1, exportWave: 1, transfer: [whHcm1, whDn, 'Điều chuyển liên miền từ Kho Tổng HCM chi viện Kho Trung chuyển Đà Nẵng'] },
    { daysAgo: 13, importWave: 1, exportWave: 1 },
    { daysAgo: 12, importWave: 0, exportWave: 2 },
    { daysAgo: 11, importWave: 1, exportWave: 1 },
    { daysAgo: 10, importWave: 1, exportWave: 2, transfer: [whHn1, whHp, 'Chuyển hàng đường bộ từ Kho Tổng Hà Nội về Kho Chi nhánh Hải Phòng'] },
    { daysAgo: 9, importWave: 0, exportWave: 1 },
    { daysAgo: 8, importWave: 1, exportWave: 1 },
    { daysAgo: 7, importWave: 1, exportWave: 2 },
    { daysAgo: 6, importWave: 2, exportWave: 1, transfer: [whHcm1, whHcm2, 'Điều phối hàng trưng bày từ Kho Tân Tạo về Chi nhánh Quận 1'] },
    { daysAgo: 5, importWave: 1, exportWave: 2 },
    { daysAgo: 4, importWave: 1, exportWave: 1, transfer: [whHcm1, whCt, 'Điều chuyển hàng phân phối khu vực Tây Nam Bộ về Kho Cần Thơ'] },
    { daysAgo: 3, importWave: 2, exportWave: 2 },
    { daysAgo: 2, importWave: 1, exportWave: 2, transfer: [whHn1, whHn3, 'Cân đối tồn kho linh kiện PC từ Kho Long Biên sang Chi nhánh Hà Đông'] },
    { daysAgo: 1, importWave: 2, exportWave: 2 },
    // Ngày hôm nay (daysAgo = 0): 2 phiếu nhập + 2 phiếu xuất + 1 phiếu điều chuyển -> KPI "Giao dịch hôm nay" = 5
    { daysAgo: 0, importWave: 2, exportWave: 2, transfer: [whHcm1, whHcm3, 'Điều chuyển nhanh lô hàng chuẩn bị giao đường hàng không tại Kho Tân Bình'] },
  ];

  // Các sản phẩm "chủ lực" để Top Exported Products có sự phân hóa đẹp mắt
  const hotExportIndices = [2, 5, 8, 11, 12, 16, 17, 21, 3, 9, 13, 18];

  for (let sIdx = 0; sIdx < scheduleDays.length; sIdx++) {
    const slot = scheduleDays[sIdx];

    // Phiếu NHẬP (IMPORT)
    for (let k = 0; k < slot.importWave; k++) {
      const wh = activeWhs[(sIdx + k * 2) % activeWhs.length];
      const sup = getSup(sIdx + k);
      const creator = operators[(sIdx + k) % operators.length];
      const itemCount = 2 + ((sIdx + k) % 2); // 2-3 mặt hàng mỗi phiếu
      const items: SeedTxSpec['items'] = [];
      for (let m = 0; m < itemCount; m++) {
        const prod = getProd(sIdx * 3 + k * 5 + m * 2 + 2);
        const qty = 15 + ((sIdx * 7 + k * 11 + m * 9) % 45);
        items.push({
          product: prod,
          qty,
          price: Number(prod.cost_price || 1500000),
        });
      }
      const createdAt =
        slot.daysAgo === 0
          ? daysAgoAt(0, 2 + k * 2, 15 + k * 10)
          : daysAgoAt(slot.daysAgo, 9 + k * 3, 15 + (sIdx % 3) * 10);

      txSpecs.push({
        reference_no: `PNK-${ym}-${pad(importSeq++)}`,
        type: StockTransactionType.IMPORT,
        warehouse: wh,
        targetWarehouse: null,
        supplier: sup,
        customer: null,
        creator,
        createdAt,
        note: `${importNotes[(sIdx + k) % importNotes.length]} (${sup.name})`,
        items,
      });
    }

    // Phiếu XUẤT (EXPORT)
    for (let k = 0; k < slot.exportWave; k++) {
      const wh = activeWhs[(sIdx + k + 1) % activeWhs.length];
      const cus = customers.length > 0 ? getCus(sIdx + k) : null;
      const creator = operators[(sIdx + k + 2) % operators.length];
      const itemCount = 2 + ((sIdx + k + 1) % 2); // 2-3 mặt hàng mỗi phiếu
      const items: SeedTxSpec['items'] = [];
      for (let m = 0; m < itemCount; m++) {
        const pIdx = hotExportIndices[(sIdx + k * 2 + m * 3) % hotExportIndices.length];
        const prod = getProd(pIdx);
        const qty = 8 + ((sIdx * 5 + k * 9 + m * 7) % 32);
        items.push({
          product: prod,
          qty,
          price: Number(prod.selling_price || 2200000),
        });
      }
      const createdAt =
        slot.daysAgo === 0
          ? daysAgoAt(0, 1 + k * 2, 20 + k * 15)
          : daysAgoAt(slot.daysAgo, 11 + k * 3, 25 + (sIdx % 2) * 15);

      txSpecs.push({
        reference_no: `PXK-${ym}-${pad(exportSeq++)}`,
        type: StockTransactionType.EXPORT,
        warehouse: wh,
        targetWarehouse: null,
        supplier: null,
        customer: cus,
        creator,
        createdAt,
        note: cus
          ? `${exportNotes[(sIdx + k) % exportNotes.length]} — ${cus.name}`
          : exportNotes[(sIdx + k) % exportNotes.length],
        items,
      });
    }

    // Phiếu ĐIỀU CHUYỂN (TRANSFER)
    if (slot.transfer) {
      const [srcWh, dstWh, note] = slot.transfer;
      const creator = operators[(sIdx + 1) % operators.length];
      const p1 = getProd(sIdx * 2 + 4);
      const p2 = getProd(sIdx * 2 + 9);
      const createdAt =
        slot.daysAgo === 0
          ? daysAgoAt(0, 0, 45)
          : daysAgoAt(slot.daysAgo, 15, 30);

      txSpecs.push({
        reference_no: `PDC-${ym}-${pad(transferSeq++)}`,
        type: StockTransactionType.TRANSFER,
        warehouse: srcWh,
        targetWarehouse: dstWh,
        supplier: null,
        customer: null,
        creator,
        createdAt,
        note,
        items: [
          { product: p1, qty: 12 + (sIdx % 14), price: Number(p1.cost_price || 1200000) },
          { product: p2, qty: 8 + (sIdx % 10), price: Number(p2.cost_price || 1800000) },
        ],
      });
    }
  }

  // 2) Thêm 3 phiếu ĐIỀU CHỈNH (ADJUSTMENT) khớp với các đợt kiểm kê đã chốt
  const adjustDefs = [
    { daysAgo: 18, wh: whHn1, creator: managerHn, note: 'Cân bằng tồn kho sau phiên kiểm kê định kỳ Kho Tổng Hà Nội', pIdx: 6, diff: 2, counted: 46 },
    { daysAgo: 9, wh: whHcm1, creator: managerHcm, note: 'Điều chỉnh số liệu sau kiểm kê đột xuất khu vực Kho Tân Tạo', pIdx: 10, diff: 1, counted: 39 },
    { daysAgo: 2, wh: whDn, creator: admin, note: 'Cân bằng tồn kho thực tế sau kiểm kê Kho Trung chuyển Đà Nẵng', pIdx: 14, diff: 3, counted: 28 },
  ];

  for (const adj of adjustDefs) {
    const prod = getProd(adj.pIdx);
    txSpecs.push({
      reference_no: `PDCK-${ym}-${pad(adjustSeq++)}`,
      type: StockTransactionType.ADJUSTMENT,
      warehouse: adj.wh,
      targetWarehouse: null,
      supplier: null,
      customer: null,
      creator: adj.creator,
      createdAt: daysAgoAt(adj.daysAgo, 16, 40),
      note: adj.note,
      items: [
        {
          product: prod,
          qty: adj.diff,
          counted: adj.counted,
          price: Number(prod.cost_price || 1500000),
        },
      ],
    });
  }

  const savedTransactions: StockTransactionEntity[] = [];

  for (let idx = 0; idx < txSpecs.length; idx++) {
    const spec = txSpecs[idx];
    let tx = await txRepo.findOne({ where: { reference_no: spec.reference_no } });
    if (!tx) {
      tx = txRepo.create({
        type: spec.type,
        reference_no: spec.reference_no,
        warehouse_id: spec.warehouse.id,
        target_warehouse_id: spec.targetWarehouse?.id || null,
        supplier_id: spec.supplier?.id || null,
        customer_id: spec.customer?.id || null,
        created_by_user_id: spec.creator.id,
        note: spec.note,
        created_at: spec.createdAt,
      });
      tx = await txRepo.save(tx);

      // Đảm bảo created_at đúng ngày trong lịch sử (tránh DB default ghi đè)
      await txRepo.update(tx.id, { created_at: spec.createdAt });

      const itemsToSave: StockTransactionItemEntity[] = [];
      for (let m = 0; m < spec.items.length; m++) {
        const it = spec.items[m];
        if (!it.product) continue;
        const item = itemRepo.create({
          transaction_id: tx.id,
          product_id: it.product.id,
          location_id: getLocId(spec.warehouse.id, idx + m),
          target_location_id: spec.targetWarehouse
            ? getLocId(spec.targetWarehouse.id, idx + m)
            : null,
          quantity: it.qty,
          counted_quantity: it.counted ?? null,
          unit_price: it.price,
          total_price: it.qty * it.price,
        });
        itemsToSave.push(item);
      }
      if (itemsToSave.length > 0) {
        await itemRepo.save(itemsToSave);
      }
    }
    savedTransactions.push(tx);
  }

  logger.log(
    `Tổng cộng: ${savedTransactions.length} phiếu giao dịch kho (Nhập/Xuất/Chuyển/Điều chỉnh) trải đều 30 ngày gần nhất đã sẵn sàng.`,
  );
  return savedTransactions;
}

if (require.main === module) {
  runStandaloneSeed(seedStockTransactions, 'StockTransactionsSeed');
}

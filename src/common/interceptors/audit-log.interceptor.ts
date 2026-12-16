import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuditLogsService } from '../../modules/audit-logs/audit-logs.service';

const SENSITIVE_KEYS = new Set([
  'password',
  'current_password',
  'new_password',
  'confirm_password',
  'refresh_token',
  'access_token',
  'token',
]);

function sanitizePayload(input: any, depth = 0): any {
  if (input === null || input === undefined) return undefined;
  if (depth > 3) return '[Nested]';
  if (Array.isArray(input)) {
    return input.slice(0, 15).map((item) => sanitizePayload(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '***';
      } else if (typeof v === 'string' && v.length > 300) {
        out[k] = `${v.slice(0, 300)}...`;
      } else {
        out[k] = sanitizePayload(v, depth + 1);
      }
    }
    return out;
  }
  return input;
}

function resolveActionAndEntity(
  method: string,
  cleanPath: string,
): { action: string; entityName: string } | null {
  const m = method.toUpperCase();
  const segments = cleanPath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const root = segments[0];
  const sub = segments[1] || '';
  const tail = segments[segments.length - 1] || '';

  // Bỏ qua các endpoint ồn ào hoặc không cần ghi audit
  if (root === 'auth' && sub === 'refresh') return null;
  if (root === 'notifications') return null;
  if (root === 'health') return null;

  // Chỉ log các request thay đổi dữ liệu (POST/PUT/PATCH/DELETE) và GET /export/*
  if (m === 'GET') {
    if (root === 'export' && sub !== 'templates') {
      return {
        action: sub === 'inventory' ? 'EXPORT_EXCEL_INVENTORY' : 'EXPORT_EXCEL_TRANSACTIONS',
        entityName: 'ExcelReport',
      };
    }
    return null;
  }

  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)) return null;

  // 1. Auth
  if (root === 'auth') {
    if (sub === 'login') return { action: 'LOGIN', entityName: 'Auth' };
    if (sub === 'logout') return { action: 'LOGOUT', entityName: 'Auth' };
    if (sub === 'change-password') return { action: 'CHANGE_PASSWORD', entityName: 'Auth' };
    return { action: `AUTH_${sub.toUpperCase()}`, entityName: 'Auth' };
  }

  // 2. Stock Transactions
  if (root === 'stock-transactions') {
    if (sub === 'import') return { action: 'CREATE_STOCK_IMPORT', entityName: 'StockTransaction' };
    if (sub === 'export') return { action: 'CREATE_STOCK_EXPORT', entityName: 'StockTransaction' };
    if (sub === 'transfer') return { action: 'CREATE_STOCK_TRANSFER', entityName: 'StockTransaction' };
    if (sub === 'adjustment') return { action: 'CREATE_STOCK_ADJUSTMENT', entityName: 'StockTransaction' };
    return { action: `${m}_STOCK_TRANSACTION`, entityName: 'StockTransaction' };
  }

  // 3. Purchase Orders
  if (root === 'purchase-orders') {
    if (tail === 'submit') return { action: 'SUBMIT_PURCHASE_ORDER', entityName: 'PurchaseOrder' };
    if (tail === 'approve') return { action: 'APPROVE_PURCHASE_ORDER', entityName: 'PurchaseOrder' };
    if (tail === 'order') return { action: 'ORDER_PURCHASE_ORDER', entityName: 'PurchaseOrder' };
    if (tail === 'receive') return { action: 'RECEIVE_PURCHASE_ORDER', entityName: 'PurchaseOrder' };
    if (tail === 'cancel') return { action: 'CANCEL_PURCHASE_ORDER', entityName: 'PurchaseOrder' };
    const verb = m === 'POST' ? 'CREATE' : m === 'DELETE' ? 'DELETE' : 'UPDATE';
    return { action: `${verb}_PURCHASE_ORDER`, entityName: 'PurchaseOrder' };
  }

  // 4. Stocktaking
  if (root === 'stocktaking') {
    if (tail === 'counts') return { action: 'STOCKTAKING_COUNT', entityName: 'StocktakingSession' };
    if (tail === 'complete') return { action: 'STOCKTAKING_COMPLETE', entityName: 'StocktakingSession' };
    if (tail === 'cancel') return { action: 'STOCKTAKING_CANCEL', entityName: 'StocktakingSession' };
    if (m === 'POST') return { action: 'STOCKTAKING_START', entityName: 'StocktakingSession' };
    if (m === 'DELETE') return { action: 'DELETE_STOCKTAKING', entityName: 'StocktakingSession' };
    return { action: 'UPDATE_STOCKTAKING', entityName: 'StocktakingSession' };
  }

  // 5. AI Assistant
  if (root === 'assistant') {
    return { action: 'AI_ASSISTANT_QUERY', entityName: 'Assistant' };
  }

  // 6. Excel Import
  if (root === 'import') {
    return {
      action: sub === 'products' ? 'IMPORT_EXCEL_PRODUCTS' : 'IMPORT_EXCEL_STOCK',
      entityName: 'ExcelReport',
    };
  }

  // 7. Standard CRUD entities
  const entityMap: Record<string, { name: string; tag: string }> = {
    users: { name: 'User', tag: 'USER' },
    products: { name: 'Product', tag: 'PRODUCT' },
    categories: { name: 'Category', tag: 'CATEGORY' },
    units: { name: 'Unit', tag: 'UNIT' },
    warehouses: { name: 'Warehouse', tag: 'WAREHOUSE' },
    locations: { name: 'WarehouseLocation', tag: 'LOCATION' },
    suppliers: { name: 'Supplier', tag: 'SUPPLIER' },
    customers: { name: 'Customer', tag: 'CUSTOMER' },
  };

  const mapped = entityMap[root];
  if (mapped) {
    if (root === 'users' && tail === 'reset-password') {
      return { action: 'RESET_PASSWORD', entityName: 'User' };
    }
    if (root === 'users' && tail === 'avatar') {
      return { action: 'UPDATE_AVATAR', entityName: 'User' };
    }
    if (root === 'products' && segments.includes('images')) {
      const imgAction = m === 'DELETE' ? 'DELETE_PRODUCT_IMAGE' : 'UPDATE_PRODUCT_IMAGE';
      return { action: imgAction, entityName: 'Product' };
    }
    if (root === 'warehouses' && segments.includes('locations')) {
      return { action: 'CREATE_LOCATION', entityName: 'WarehouseLocation' };
    }
    const verb = m === 'POST' ? 'CREATE' : m === 'DELETE' ? 'DELETE' : 'UPDATE';
    return { action: `${verb}_${mapped.tag}`, entityName: mapped.name };
  }

  const fallbackVerb = m === 'POST' ? 'CREATE' : m === 'DELETE' ? 'DELETE' : 'UPDATE';
  return {
    action: `${fallbackVerb}_${root.toUpperCase().replace(/-/g, '_')}`,
    entityName: root,
  };
}

function extractClientIp(req: any): string | null {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const ip = req.ip || req.socket?.remoteAddress || null;
  if (typeof ip === 'string' && ip.startsWith('::ffff:')) {
    return ip.slice(7);
  }
  return ip;
}

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest();
    const method: string = req.method || '';
    const rawUrl: string = req.originalUrl || req.url || '';
    const cleanPath = rawUrl.split('?')[0];

    const resolved = resolveActionAndEntity(method, cleanPath);
    if (!resolved) {
      return next.handle();
    }

    const ipAddress = extractClientIp(req);
    const paramId = req.params?.id || null;
    const sanitizedBody = sanitizePayload(req.body);

    return next.handle().pipe(
      tap((responseBody) => {
        const payload = responseBody?.data ?? responseBody;
        const userId: string | null =
          req.user?.id ||
          payload?.user?.id ||
          null;

        const entityId: string | null =
          payload?.reference_no ||
          payload?.code ||
          payload?.sku ||
          payload?.id ||
          paramId ||
          (resolved.action === 'LOGIN' ? payload?.user?.username : null) ||
          null;

        const details: Record<string, any> = {
          method,
          path: cleanPath,
        };
        if (sanitizedBody && typeof sanitizedBody === 'object' && Object.keys(sanitizedBody).length > 0) {
          details.input = sanitizedBody;
        }
        if (payload?.reference_no) details.reference_no = payload.reference_no;
        if (payload?.code) details.code = payload.code;
        if (payload?.name) details.name = payload.name;
        if (payload?.status) details.status = payload.status;
        if (resolved.action === 'AI_ASSISTANT_QUERY' && sanitizedBody?.message) {
          details.prompt = sanitizedBody.message;
        }

        // Ghi log bất đồng bộ để không làm chậm response
        void this.auditLogsService.recordLog({
          user_id: userId || undefined,
          action: resolved.action,
          entity_name: resolved.entityName,
          entity_id: entityId ? String(entityId).slice(0, 100) : undefined,
          details,
          ip_address: ipAddress || undefined,
        });
      }),
    );
  }
}

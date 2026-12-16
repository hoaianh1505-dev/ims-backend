import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_GUARD, APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { RequestContextMiddleware } from './common/middlewares/request-context.middleware';
import { AppService } from './app.service';
import appConfig from './config/app.config';
import jwtConfig from './config/jwt.config';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { AuditLogInterceptor } from './common/interceptors/audit-log.interceptor';
import { DatabaseBootstrapService } from './common/services/database-bootstrap.service';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { UnitsModule } from './modules/units/units.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { CustomersModule } from './modules/customers/customers.module';
import { ProductsModule } from './modules/products/products.module';
import { WarehousesModule } from './modules/warehouses/warehouses.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { StockTransactionsModule } from './modules/stock-transactions/stock-transactions.module';
import { PurchaseOrdersModule } from './modules/purchase-orders/purchase-orders.module';
import { StocktakingModule } from './modules/stocktaking/stocktaking.module';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { ExcelModule } from './modules/excel/excel.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { AssistantModule } from './modules/assistant/assistant.module';
import { AppController } from './app.controller';
import { UploadModule } from './modules/upload/upload.module';
import { MailModule } from './modules/mail/mail.module';
import { NotificationsModule } from './modules/notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, jwtConfig],
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isSsl = config.get('DB_SSL') === 'true';
        return {
          type: 'postgres',
          host: config.get('DB_HOST', 'localhost'),
          port: parseInt(config.get('DB_PORT', '5432'), 10),
          username: config.get('DB_USERNAME') || config.get('DB_USER', 'postgres'),
          password: config.get('DB_PASSWORD'),
          database: config.get('DB_DATABASE') || config.get('DB_NAME', 'ims_db'),
          entities: [],
          autoLoadEntities: true,
          synchronize: config.get('NODE_ENV') !== 'production' || config.get('DB_SYNC') === 'true',
          ssl: isSsl ? { rejectUnauthorized: false } : false,
        };
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    UsersModule,
    AuthModule,
    CategoriesModule,
    UnitsModule,
    SuppliersModule,
    CustomersModule,
    ProductsModule,
    UploadModule,
    WarehousesModule,
    InventoryModule,
    StockTransactionsModule,
    PurchaseOrdersModule,
    StocktakingModule,
    AuditLogsModule,
    ExcelModule,
    DashboardModule,
    AssistantModule,
    MailModule,
    NotificationsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    DatabaseBootstrapService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditLogInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
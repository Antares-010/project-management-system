import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SystemRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Get real-time progress analytics from PostgreSQL' })
  @ApiQuery({ name: 'workspaceId', required: false })
  getStats(
    @CurrentUser() user: AuthenticatedUser,
    @Query('workspaceId') workspaceId?: string,
  ) {
    return this.dashboardService.getStats(user, workspaceId);
  }

  @Get('admin')
  @Roles(SystemRole.ADMIN)
  @ApiOperation({ summary: 'Admin: Get system-wide platform statistics' })
  getAdminStats() {
    return this.dashboardService.getAdminSystemStats();
  }
}

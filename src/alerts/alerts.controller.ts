import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AlertsService } from './alerts.service';
import { AlertResponseDto } from './dto/alert-response.dto';

@ApiTags('Alerts')
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get()
  @ApiOperation({ summary: 'Get fraud alerts for a user' })
  @ApiQuery({ name: 'user_id', type: 'string', required: true })
  @ApiResponse({
    status: 200,
    description: 'List of fraud alerts',
    type: [AlertResponseDto],
  })
  async getAlerts(@Query('user_id') userId: string): Promise<AlertResponseDto[]> {
    const alerts = await this.alertsService.getAlerts(userId);
    return alerts.map((alert) => ({
      id: alert.id,
      user_id: alert.user_id,
      rule: alert.rule,
      details: alert.details,
      created_at: alert.created_at.toISOString(),
    }));
  }
}

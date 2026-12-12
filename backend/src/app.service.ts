import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHealth() {
    return {
      status: 'ok',
      service: 'project-management-system-api',
      timestamp: new Date().toISOString(),
    };
  }
}

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { AccessControlService } from '../common/services/access-control.service';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { PrismaService } from '../prisma/prisma.service';

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:5173'],
    credentials: true,
  },
  namespace: '/',
})
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly accessControl: AccessControlService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const authToken =
        (client.handshake.auth?.token as string | undefined) ||
        client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

      if (!authToken) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<JwtPayload>(authToken, {
        secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          avatarUrl: true,
          isActive: true,
        },
      });

      if (!user || !user.isActive) {
        client.disconnect(true);
        return;
      }

      const authenticatedUser: AuthenticatedUser = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        avatarUrl: user.avatarUrl,
      };

      client.data.user = authenticatedUser;
      await client.join(`user:${user.id}`);
      this.logger.debug(`Socket connected: ${client.id} (user: ${user.email})`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const user = client.data.user as AuthenticatedUser | undefined;
    if (user) {
      this.logger.debug(`Socket disconnected: ${client.id} (${user.email})`);
    }
  }

  @SubscribeMessage('join_project')
  async handleJoinProject(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { projectId?: string },
  ) {
    const user = client.data.user as AuthenticatedUser | undefined;
    if (!user || !payload?.projectId) {
      return { ok: false };
    }
    try {
      await this.accessControl.assertProjectAccess(user, payload.projectId);
      await client.join(`project:${payload.projectId}`);
      return { ok: true, projectId: payload.projectId };
    } catch {
      return { ok: false, error: 'Forbidden' };
    }
  }

  @SubscribeMessage('leave_project')
  async handleLeaveProject(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { projectId?: string },
  ) {
    if (payload?.projectId) {
      await client.leave(`project:${payload.projectId}`);
    }
    return { ok: true };
  }

  emitToUser(userId: string, event: string, data: unknown): void {
    this.server?.to(`user:${userId}`).emit(event, data);
  }

  emitToProject(projectId: string, event: string, data: unknown): void {
    this.server?.to(`project:${projectId}`).emit(event, data);
  }
}

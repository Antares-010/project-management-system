import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type';
import {
  AddProjectMemberDto,
  AddWorkspaceMemberDto,
  UpdateProjectMemberRoleDto,
  UpdateWorkspaceMemberRoleDto,
} from './dto/member.dto';
import { MembersService } from './members.service';

@ApiTags('Members')
@ApiBearerAuth()
@Controller()
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get('workspaces/:workspaceId/members')
  @ApiOperation({ summary: 'List members in a workspace' })
  listWorkspaceMembers(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ) {
    return this.membersService.listWorkspaceMembers(user, workspaceId);
  }

  @Post('workspaces/:workspaceId/members')
  @ApiOperation({ summary: 'Add member to a workspace (Manager/Admin)' })
  addWorkspaceMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() dto: AddWorkspaceMemberDto,
  ) {
    return this.membersService.addWorkspaceMember(user, workspaceId, dto);
  }

  @Patch('workspaces/:workspaceId/members/:userId')
  @ApiOperation({ summary: 'Update workspace member role (Manager/Admin)' })
  updateWorkspaceMemberRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
    @Body() dto: UpdateWorkspaceMemberRoleDto,
  ) {
    return this.membersService.updateWorkspaceMemberRole(
      user,
      workspaceId,
      targetUserId,
      dto,
    );
  }

  @Delete('workspaces/:workspaceId/members/:userId')
  @ApiOperation({ summary: 'Remove member from workspace (Manager/Admin)' })
  removeWorkspaceMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
  ) {
    return this.membersService.removeWorkspaceMember(
      user,
      workspaceId,
      targetUserId,
    );
  }

  @Get('projects/:projectId/members')
  @ApiOperation({ summary: 'List members in a project' })
  listProjectMembers(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.membersService.listProjectMembers(user, projectId);
  }

  @Post('projects/:projectId/members')
  @ApiOperation({ summary: 'Add member to a project (Manager/Admin)' })
  addProjectMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: AddProjectMemberDto,
  ) {
    return this.membersService.addProjectMember(user, projectId, dto);
  }

  @Patch('projects/:projectId/members/:userId')
  @ApiOperation({ summary: 'Update project member role (Manager/Admin)' })
  updateProjectMemberRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
    @Body() dto: UpdateProjectMemberRoleDto,
  ) {
    return this.membersService.updateProjectMemberRole(
      user,
      projectId,
      targetUserId,
      dto,
    );
  }

  @Delete('projects/:projectId/members/:userId')
  @ApiOperation({ summary: 'Remove member from project (Manager/Admin)' })
  removeProjectMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
  ) {
    return this.membersService.removeProjectMember(
      user,
      projectId,
      targetUserId,
    );
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

export class Baseline1795985097214 implements MigrationInterface {
  name = 'Baseline1795985097214';
  transaction = false;

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`user\` (
        \`id\` varchar(36) NOT NULL,
        \`is_active\` tinyint NOT NULL DEFAULT 1,
        \`token_version\` int UNSIGNED NOT NULL DEFAULT 0,
        \`email\` varchar(32) NOT NULL,
        \`password\` varchar(100) NOT NULL,
        \`role\` enum ('user', 'admin') NOT NULL DEFAULT 'user',
        \`first_name\` varchar(30) NOT NULL,
        \`middle_name\` varchar(30) NULL,
        \`last_name\` varchar(30) NOT NULL,
        \`birth_date\` date NULL,
        \`number\` varchar(15) NULL,
        \`description\` varchar(500) NULL,
        \`created\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_e12875dfb3b1d92d7d7c5377e2\` (\`email\`),
        INDEX \`IDX_user_created_id\` (\`created\` DESC, \`id\` ASC),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`project\` (
        \`id\` varchar(36) NOT NULL,
        \`is_active\` tinyint NOT NULL DEFAULT 1,
        \`name\` varchar(50) NOT NULL,
        \`description\` varchar(500) NULL,
        \`created\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`owner_id\` varchar(36) NOT NULL,
        INDEX \`IDX_project_created_id\` (\`created\` DESC, \`id\` ASC),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_d40afe32d1d771bea7a5f468185\` FOREIGN KEY (\`owner_id\`) REFERENCES \`user\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`project_participant\` (
        \`is_active\` tinyint NOT NULL DEFAULT 1,
        \`user_id\` varchar(36) NOT NULL,
        \`project_id\` varchar(36) NOT NULL,
        \`created\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`user_id\`, \`project_id\`),
        CONSTRAINT \`FK_e13ab735b57bcde24c324a06bc0\` FOREIGN KEY (\`user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION,
        CONSTRAINT \`FK_2e1318023aa0e53776bd8b548ea\` FOREIGN KEY (\`project_id\`) REFERENCES \`project\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`task\` (
        \`id\` varchar(36) NOT NULL,
        \`name\` varchar(50) NOT NULL,
        \`priority\` enum ('low', 'regular', 'high') NOT NULL,
        \`status\` enum ('new', 'in_work', 'delayed', 'rejected', 'completed', 'returned') NOT NULL DEFAULT 'new',
        \`estimated_time\` int UNSIGNED NOT NULL,
        \`description\` varchar(5000) NULL,
        \`time_start\` datetime(3) NULL,
        \`time_end\` datetime(3) NULL,
        \`started_at\` datetime(3) NULL,
        \`executed_at\` datetime(3) NULL,
        \`updated_at\` datetime(3) NULL,
        \`created_at\` datetime(3) NOT NULL,
        \`projectId\` varchar(36) NOT NULL,
        \`assigneeId\` varchar(36) NOT NULL,
        \`authorId\` varchar(36) NOT NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_task_project_created_id\` (\`projectId\`, \`created_at\`, \`id\`),
        INDEX \`IDX_task_project_assignee_created_id\` (\`projectId\`, \`assigneeId\`, \`created_at\`, \`id\`),
        INDEX \`IDX_task_project_status_created_id\` (\`projectId\`, \`status\`, \`created_at\`, \`id\`),
        INDEX \`IDX_task_project_priority_created_id\` (\`projectId\`, \`priority\`, \`created_at\`, \`id\`),
        CONSTRAINT \`FK_3797a20ef5553ae87af126bc2fe\` FOREIGN KEY (\`projectId\`) REFERENCES \`project\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION,
        CONSTRAINT \`FK_7384988f7eeb777e44802a0baca\` FOREIGN KEY (\`assigneeId\`) REFERENCES \`user\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION,
        CONSTRAINT \`FK_30cb9d78297c1f2a2e07df1a616\` FOREIGN KEY (\`authorId\`) REFERENCES \`user\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`task_comment\` (
        \`id\` varchar(36) NOT NULL,
        \`text\` varchar(1000) NOT NULL,
        \`change_reason\` varchar(150) NULL,
        \`updated_at\` datetime(3) NULL,
        \`created_at\` datetime(3) NOT NULL,
        \`authorId\` varchar(36) NOT NULL,
        \`taskId\` varchar(36) NOT NULL,
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_e0e20a1abae5cee7a04a578e0d6\` FOREIGN KEY (\`authorId\`) REFERENCES \`user\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION,
        CONSTRAINT \`FK_0fed042ede2365de8b32e105cc6\` FOREIGN KEY (\`taskId\`) REFERENCES \`task\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE \`task_time\` (
        \`id\` varchar(36) NOT NULL,
        \`date\` datetime(3) NOT NULL,
        \`time_spent\` int UNSIGNED NOT NULL,
        \`change_reason\` varchar(150) NULL,
        \`updated_at\` datetime(3) NULL,
        \`created_at\` datetime(3) NOT NULL,
        \`authorId\` varchar(36) NOT NULL,
        \`taskId\` varchar(36) NOT NULL,
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_b27841ba8c11107f26345d191fc\` FOREIGN KEY (\`authorId\`) REFERENCES \`user\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION,
        CONSTRAINT \`FK_ea79c5c80f0a03652eeb358960a\` FOREIGN KEY (\`taskId\`) REFERENCES \`task\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `task_time`');
    await queryRunner.query('DROP TABLE `task_comment`');
    await queryRunner.query('DROP TABLE `task`');
    await queryRunner.query('DROP TABLE `project_participant`');
    await queryRunner.query('DROP TABLE `project`');
    await queryRunner.query('DROP TABLE `user`');
  }
}

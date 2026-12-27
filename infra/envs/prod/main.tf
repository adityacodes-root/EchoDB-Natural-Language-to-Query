# URL-safe password so POSTGRES_URL needs no percent-encoding.
resource "random_password" "db" {
  length  = 24
  special = false
}

resource "random_password" "workspace_secret" {
  length  = 48
  special = false
}

module "vpc" {
  source = "../../modules/vpc"

  project     = var.project
  environment = var.environment
}

module "database" {
  source = "../../modules/database"

  project               = var.project
  environment           = var.environment
  private_subnet_ids    = module.vpc.private_subnet_ids
  rds_security_group_id = module.vpc.rds_security_group_id
  db_password           = random_password.db.result
}

module "app" {
  source = "../../modules/app"

  project               = var.project
  environment           = var.environment
  aws_region            = var.aws_region
  vpc_id                = module.vpc.vpc_id
  public_subnet_ids     = module.vpc.public_subnet_ids
  alb_security_group_id = module.vpc.alb_security_group_id
  app_security_group_id = module.vpc.app_security_group_id
  db_address            = module.database.address
  db_port               = module.database.port
  db_name               = module.database.db_name
  db_username           = module.database.username
  db_password           = random_password.db.result
  workspace_secret      = random_password.workspace_secret.result
  seed_bucket_name      = var.seed_bucket_name
  domain_name           = var.domain_name
  route53_zone_id       = var.route53_zone_id
  acm_certificate_arn   = var.acm_certificate_arn
  alert_email           = var.alert_email
  monthly_budget_usd    = var.monthly_budget_usd
  use_fargate_spot      = var.use_fargate_spot
  image_tag             = var.image_tag
  task_cpu              = var.task_cpu
  task_memory           = var.task_memory
  rate_limit_per_minute = var.rate_limit_per_minute
  allow_write_queries   = var.allow_write_queries
}

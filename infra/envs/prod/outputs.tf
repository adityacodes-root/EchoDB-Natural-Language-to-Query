output "app_url" {
  value = module.app.app_url
}

output "alb_dns_name" {
  value = module.app.alb_dns_name
}

output "ecr_app_url" {
  value = module.app.ecr_app_url
}

output "ecr_seed_url" {
  value = module.app.ecr_seed_url
}

output "seed_bucket_name" {
  value = module.app.seed_bucket_name
}

output "ecs_cluster_name" {
  value = module.app.ecs_cluster_name
}

output "ecs_service_name" {
  value = module.app.ecs_service_name
}

output "seed_task_definition" {
  value = module.app.seed_task_definition
}

output "gemini_api_key_parameter" {
  value = module.app.gemini_api_key_parameter
}

output "public_subnet_ids" {
  value = module.vpc.public_subnet_ids
}

output "app_security_group_id" {
  value = module.vpc.app_security_group_id
}

output "rds_endpoint" {
  value = module.database.endpoint
}

output "github_deploy_role_arn" {
  value = aws_iam_role.github_deploy.arn
}

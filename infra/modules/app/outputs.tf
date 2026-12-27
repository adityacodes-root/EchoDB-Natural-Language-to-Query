output "alb_dns_name" {
  value = aws_lb.this.dns_name
}

output "app_url" {
  value = local.has_tls ? "https://${var.domain_name != "" ? var.domain_name : aws_lb.this.dns_name}" : "http://${var.domain_name != "" ? var.domain_name : aws_lb.this.dns_name}"
}

output "ecr_app_url" {
  value = aws_ecr_repository.app.repository_url
}

output "ecr_app_arn" {
  value = aws_ecr_repository.app.arn
}

output "ecr_seed_url" {
  value = aws_ecr_repository.seed.repository_url
}

output "ecr_seed_arn" {
  value = aws_ecr_repository.seed.arn
}

output "seed_bucket_name" {
  value = aws_s3_bucket.seed_data.bucket
}

output "ecs_cluster_name" {
  value = aws_ecs_cluster.this.name
}

output "ecs_service_name" {
  value = aws_ecs_service.app.name
}

output "ecs_service_arn" {
  value = aws_ecs_service.app.id
}

output "seed_task_definition" {
  value = aws_ecs_task_definition.seed.family
}

output "gemini_api_key_parameter" {
  value = aws_ssm_parameter.gemini_api_key.name
}

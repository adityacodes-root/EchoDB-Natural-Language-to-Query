variable "project" {
  type = string
}

variable "environment" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "public_subnet_ids" {
  type = list(string)
}

variable "alb_security_group_id" {
  type = string
}

variable "app_security_group_id" {
  type = string
}

variable "db_address" {
  type = string
}

variable "db_port" {
  type = number
}

variable "db_name" {
  type = string
}

variable "db_username" {
  type = string
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "workspace_secret" {
  type      = string
  sensitive = true
}

variable "app_port" {
  type    = number
  default = 3000
}

variable "task_cpu" {
  type    = number
  default = 256
}

variable "task_memory" {
  type    = number
  default = 1024
}

variable "desired_count" {
  type    = number
  default = 1
}

variable "use_fargate_spot" {
  type    = bool
  default = true
}

variable "image_tag" {
  type    = string
  default = "latest"
}

variable "acm_certificate_arn" {
  type    = string
  default = ""
}

variable "domain_name" {
  type    = string
  default = ""
}

variable "route53_zone_id" {
  type    = string
  default = ""
}

variable "log_retention_days" {
  type    = number
  default = 7
}

variable "rate_limit_per_minute" {
  type    = number
  default = 15
}

variable "allow_write_queries" {
  type    = bool
  default = true
}

variable "postgres_ssl_reject_unauthorized" {
  type    = bool
  default = false
}

variable "monthly_budget_usd" {
  type    = number
  default = 25
}

variable "alert_email" {
  type    = string
  default = ""
}

variable "seed_bucket_name" {
  type = string
}

variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "project" {
  type    = string
  default = "echodb"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "seed_bucket_name" {
  type        = string
  description = "Globally unique private S3 bucket name for seed CSVs"
}

variable "domain_name" {
  type        = string
  default     = ""
  description = "Custom hostname, e.g. echodb.ad1tya.me"
}

variable "route53_zone_id" {
  type        = string
  default     = ""
  description = "Optional Route 53 hosted zone ID to auto-create ACM cert, validation, and alias record"
}

variable "acm_certificate_arn" {
  type        = string
  default     = ""
  description = "Existing ACM cert ARN when managing DNS outside Route 53"
}

variable "alert_email" {
  type    = string
  default = ""
}

variable "monthly_budget_usd" {
  type    = number
  default = 25
}

variable "use_fargate_spot" {
  type    = bool
  default = true
}

variable "image_tag" {
  type    = string
  default = "latest"
}

variable "task_cpu" {
  type    = number
  default = 256
}

variable "task_memory" {
  type    = number
  default = 1024
}

variable "rate_limit_per_minute" {
  type    = number
  default = 15
}

variable "allow_write_queries" {
  type    = bool
  default = true
}

variable "github_repo" {
  type        = string
  default     = "adityacodes-root/EchoDB-Natural-Language-to-Query"
  description = "owner/repo allowed to assume the GitHub Actions deploy role"
}

variable "create_github_oidc_provider" {
  type    = bool
  default = true
}

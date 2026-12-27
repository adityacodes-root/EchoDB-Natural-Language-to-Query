terraform {
  backend "s3" {
    bucket       = "echodb-tfstate-420588757894-ap-south-1"
    key          = "prod/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true
  }
}

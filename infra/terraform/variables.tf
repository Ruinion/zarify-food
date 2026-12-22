variable "selectel_account_id" {
  description = "Selectel account number (shown at the top right of the control panel)."
  type        = string
}

variable "selectel_project_id" {
  description = "ID of the cloud project the server lives in."
  type        = string
}

variable "selectel_username" {
  description = "Name of the service user Terraform signs in as."
  type        = string
}

variable "selectel_password" {
  description = "Password of that service user."
  type        = string
  sensitive   = true
}

variable "pool" {
  description = "Selectel pool (region), e.g. uz-2 (Tashkent), ru-7 or ru-2 (Moscow), ru-9 (St Petersburg)."
  type        = string
}

variable "segment" {
  description = "Availability zone inside the pool. Empty: the pool's first segment, e.g. uz-1a."
  type        = string
  default     = ""
}

variable "ssh_public_key" {
  description = "Public half of the deploy key (the private half is the DEPLOY_SSH_KEY secret)."
  type        = string
}

# The smallest size that still builds the images on the server (with swap). Raise for real traffic:
# CPU and memory change in place, disks grow online.
variable "vcpus" {
  type    = number
  default = 2
}

variable "ram_mb" {
  type    = number
  default = 4096
}

variable "boot_disk_gb" {
  description = "System disk: Ubuntu, Docker images and build cache, swap."
  type        = number
  default     = 30
}

variable "data_disk_gb" {
  description = "Database, uploads, secrets and certificates live on this disk; it outlives the server."
  type        = number
  default     = 20
}

variable "boot_disk_type" {
  description = "Selectel network disk type for the system disk: fast, universal or basic."
  type        = string
  default     = "universal"
}

variable "data_disk_type" {
  type    = string
  default = "universal"
}

variable "image_name" {
  type    = string
  default = "Ubuntu 24.04 LTS 64-bit"
}

variable "external_network" {
  description = "Name of Selectel's public network that floating IPs come from."
  type        = string
  default     = "external-network"
}

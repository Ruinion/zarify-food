output "server_ip" {
  description = "Public IP of the production server."
  value       = openstack_networking_floatingip_v2.server.address
}

output "availability_zone" {
  value = local.az
}

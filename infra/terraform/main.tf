locals {
  az   = var.segment != "" ? var.segment : "${var.pool}a"
  name = "zarify-prod"
}

data "openstack_networking_network_v2" "external" {
  name = var.external_network
}

data "openstack_images_image_v2" "ubuntu" {
  name        = var.image_name
  most_recent = true
  visibility  = "public"
}

# Private network with a router to the internet; the server is reached through a floating IP.
resource "openstack_networking_network_v2" "net" {
  name           = "${local.name}-net"
  admin_state_up = true
}

resource "openstack_networking_subnet_v2" "subnet" {
  name            = "${local.name}-subnet"
  network_id      = openstack_networking_network_v2.net.id
  cidr            = "192.168.10.0/24"
  dns_nameservers = ["1.1.1.1", "8.8.8.8"]
}

resource "openstack_networking_router_v2" "router" {
  name                = "${local.name}-router"
  external_network_id = data.openstack_networking_network_v2.external.id
}

resource "openstack_networking_router_interface_v2" "router" {
  router_id = openstack_networking_router_v2.router.id
  subnet_id = openstack_networking_subnet_v2.subnet.id
}

resource "openstack_networking_port_v2" "server" {
  name       = "${local.name}-port"
  network_id = openstack_networking_network_v2.net.id

  fixed_ip {
    subnet_id = openstack_networking_subnet_v2.subnet.id
  }
}

# The public address. Kept even if the server is rebuilt, so DNS records stay right.
resource "openstack_networking_floatingip_v2" "server" {
  pool = var.external_network

  lifecycle {
    prevent_destroy = true
  }
}

resource "openstack_networking_floatingip_associate_v2" "server" {
  floating_ip = openstack_networking_floatingip_v2.server.address
  port_id     = openstack_networking_port_v2.server.id
  depends_on  = [openstack_networking_router_interface_v2.router]
}

# A private flavor with exactly the CPU and memory asked for; changing them resizes the server in place.
resource "openstack_compute_flavor_v2" "server" {
  name      = "${local.name}-${var.vcpus}cpu-${var.ram_mb}mb"
  vcpus     = var.vcpus
  ram       = var.ram_mb
  disk      = 0
  is_public = false

  lifecycle {
    create_before_destroy = true
  }
}

resource "openstack_blockstorage_volume_v3" "boot" {
  name                 = "${local.name}-boot"
  size                 = var.boot_disk_gb
  image_id             = data.openstack_images_image_v2.ubuntu.id
  volume_type          = "${var.boot_disk_type}.${local.az}"
  availability_zone    = local.az
  enable_online_resize = true

  lifecycle {
    ignore_changes = [image_id]
  }
}

# Everything that must survive: Postgres, Redis, uploads, generated secrets, TLS certificates.
resource "openstack_blockstorage_volume_v3" "data" {
  name                 = "${local.name}-data"
  size                 = var.data_disk_gb
  volume_type          = "${var.data_disk_type}.${local.az}"
  availability_zone    = local.az
  enable_online_resize = true

  lifecycle {
    prevent_destroy = true
  }
}

resource "openstack_compute_instance_v2" "server" {
  name              = local.name
  flavor_id         = openstack_compute_flavor_v2.server.id
  availability_zone = local.az

  user_data = templatefile("${path.module}/cloud-init.yaml.tftpl", {
    ssh_public_key = trimspace(var.ssh_public_key)
    # virtio disks report the first 20 characters of the volume ID as their serial number.
    data_serial = substr(openstack_blockstorage_volume_v3.data.id, 0, 20)
  })

  network {
    port = openstack_networking_port_v2.server.id
  }

  block_device {
    uuid             = openstack_blockstorage_volume_v3.boot.id
    source_type      = "volume"
    destination_type = "volume"
    boot_index       = 0
  }

  block_device {
    uuid                  = openstack_blockstorage_volume_v3.data.id
    source_type           = "volume"
    destination_type      = "volume"
    boot_index            = -1
    delete_on_termination = false
  }

  vendor_options {
    ignore_resize_confirmation = true
  }

  lifecycle {
    # A new image or cloud-init text must not rebuild a running server.
    ignore_changes = [image_id, user_data]
  }
}

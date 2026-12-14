class k8s_lab::k8s_node {
  include k8s_lab
  include k8s_lab::checkmk_agent

  # Common node-level configuration (vik1-5)
  # Ensure some K8s-specific packages
  $k8s_common_packages = ['conntrack', 'socat', 'ebtables', 'ipset']
  package { $k8s_common_packages:
    ensure => installed,
  }

  # Ensure swap is off
  exec { 'disable-swap-now':
    command => 'swapoff -a',
    onlyif  => 'swapon --summary | grep -q "^/"',
    path    => ['/usr/sbin', '/usr/bin', '/sbin', '/bin'],
  }

  # Remove the Ubuntu swap file entry from fstab (no stdlib/file_line needed)
  exec { 'disable-swap-fstab':
    command => "sed -i '\\#^/swap.img#d' /etc/fstab",
    onlyif  => "grep -q '^/swap.img' /etc/fstab",
    path    => ['/usr/sbin', '/usr/bin', '/sbin', '/bin'],
  }
}

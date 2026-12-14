node 'vik0' {
  include k8s_lab::vik0
  class { 'k8s_lab::keepalived':
    state    => 'MASTER',
    priority => 100,
  }
}

node 'vik0-ha' {
  # vik0-ha has not been migrated to ~/k8s-lab yet
  class { 'k8s_lab::vik0':
    lab_root => '/home/vik',
  }
  class { 'k8s_lab::keepalived':
    state    => 'BACKUP',
    priority => 90,
  }
}

node 'vik1', 'vik2', 'vik1.lab', 'vik2.lab' {
  include k8s_lab::k8s_node
  # Additional control plane configuration could go here
}

node 'vik3', 'vik4', 'vik5', 'vik3.lab', 'vik4.lab', 'vik5.lab' {
  include k8s_lab::k8s_node
  # Additional worker configuration could go here
}

# Default node configuration
node default {
  include k8s_lab
}

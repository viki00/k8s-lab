class k8s_lab::keepalived (
  $state             = 'BACKUP',
  $priority          = 100,
  $virtual_router_id = 51,
  $virtual_ipaddress = '10.0.0.40',
  $interface         = 'ens18',
  $auth_pass         = 'vik_lab_secret',
) {

  package { 'keepalived':
    ensure => installed,
  }

  file { '/etc/keepalived/keepalived.conf':
    ensure  => present,
    content => template('k8s_lab/keepalived.conf.erb'),
    owner   => 'root',
    group   => 'root',
    mode    => '0644',
    notify  => Service['keepalived'],
    require => Package['keepalived'],
  }

  service { 'keepalived':
    ensure  => running,
    enable  => true,
    require => Package['keepalived'],
  }
}

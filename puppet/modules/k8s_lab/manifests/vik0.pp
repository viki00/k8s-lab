class k8s_lab::vik0 {
  include k8s_lab

  # Ensure Docker is installed and running
  package { 'docker.io':
    ensure => installed,
  }

  package { 'docker-compose-v2':
    ensure => installed,
  }

  service { 'docker':
    ensure  => running,
    enable  => true,
    require => Package['docker.io'],
  }

  # Ensure user 'vik' is in the docker group
  user { 'vik':
    groups     => ['docker'],
    membership => minimum,
    require    => Package['docker.io'],
  }

  # Ensure base directories exist
  file { ['/home/vik/dns', '/home/vik/monitoring']:
    ensure => directory,
    owner  => 'vik',
    group  => 'vik',
    mode   => '0755',
  }

  # Manage DNS configuration on vik0
  file { '/home/vik/dns/hosts':
    ensure  => present,
    source  => 'puppet:///modules/k8s_lab/dns_hosts',
    owner   => 'vik',
    group   => 'vik',
    mode    => '0644',
    require => File['/home/vik/dns'],
  }

  file { '/home/vik/dns/Corefile':
    ensure  => present,
    source  => 'puppet:///modules/k8s_lab/Corefile',
    owner   => 'vik',
    group   => 'vik',
    mode    => '0644',
    require => File['/home/vik/dns'],
  }

  file { '/home/vik/dns/docker-compose.yml':
    ensure  => present,
    source  => 'puppet:///modules/k8s_lab/dns_docker-compose.yml',
    owner   => 'vik',
    group   => 'vik',
    mode    => '0644',
    require => File['/home/vik/dns'],
  }

  # NFS Mount for backups
  package { 'nfs-common':
    ensure => installed,
  }

  file { '/backup':
    ensure => directory,
  }

  mount { '/backup':
    ensure  => mounted,
    device  => '10.0.0.18:/mnt/bigdata1',
    fstype  => 'nfs',
    options => 'defaults',
    atboot  => true,
    require => [Package['nfs-common'], File['/backup']],
  }
}

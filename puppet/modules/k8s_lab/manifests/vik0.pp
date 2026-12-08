class k8s_lab::vik0 (
  # Where the lab repo's dns/ and monitoring/ live. vik0 moved to ~/k8s-lab on 2026-12-07;
  # vik0-ha still uses /home/vik until it is migrated (see site.pp).
  String $lab_root = '/home/vik/k8s-lab',
) {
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
  file { ["${lab_root}/dns", "${lab_root}/monitoring"]:
    ensure => directory,
    owner  => 'vik',
    group  => 'vik',
    mode   => '0755',
  }

  # Manage DNS configuration on vik0
  file { "${lab_root}/dns/hosts":
    ensure  => present,
    source  => 'puppet:///modules/k8s_lab/dns_hosts',
    owner   => 'vik',
    group   => 'vik',
    mode    => '0644',
    require => File["${lab_root}/dns"],
  }

  file { "${lab_root}/dns/Corefile":
    ensure  => present,
    source  => 'puppet:///modules/k8s_lab/Corefile',
    owner   => 'vik',
    group   => 'vik',
    mode    => '0644',
    require => File["${lab_root}/dns"],
  }

  file { "${lab_root}/dns/docker-compose.yml":
    ensure  => present,
    source  => 'puppet:///modules/k8s_lab/dns_docker-compose.yml',
    owner   => 'vik',
    group   => 'vik',
    mode    => '0644',
    require => File["${lab_root}/dns"],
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
    device  => '10.0.0.22:/mnt/bigdata1',
    fstype  => 'nfs',
    options => 'defaults,_netdev,nofail',
    atboot  => true,
    require => [Package['nfs-common'], File['/backup']],
  }
}

#!/bin/bash

# Usage :
#   input function | goAccess function
#
# Examples
#   error_logs | goAccessHtml > nginx-error-report.html
#   api_log | goAccess		# TUI terminal display

#-------------------------------------------------------------------------------

# Initial design notes
#
# . for running in Terminal (Not *ansi-term* - it only displays the first page),
# make this optional :  -o nginx-error-report.html
# . wrapper script or functions to provide data, select output
# access / error / api, current / all, 
# . nginx config for static,  wrapper html page, with bookmarkable page URLs


#-------------------------------------------------------------------------------

export logN=/var/log/nginx
export etcN=/etc/nginx
export lfC=--log-format=COMBINED

# Docker container name of Pretzel API server
# This filter also works, but requires update : --filter=ancestor=plantinformaticscollaboration/pretzel:v3.11.0
export DPID=$(docker ps --filter=name=$composeName-api-1 --format '{{ .ID }}')

#-------------------------------------------------------------------------------

function access_log()
{
  sudo cat $logN/access.log
}
function access_logs()
{
  cd $logN
  # echo lists in time order (same as ls -rt) because of the name format.
  for gf_i in $(sudo bash -c "echo access.log-*.gz"); do sudo zcat  $gf_i  ; done;
  sudo cat access.log-$(date +%Y%m%d);
  sudo cat access.log
}

#-------------------------------------------------------------------------------

function error_log()
{
  sudo cat $logN/error.log |\
    ~/scripts/tmp/nginx-error-to-combined.pl 
}

function error_logs()
{
  cd $logN;
  (
    sudo zcat -f $(sudo bash -c "echo error.log*.gz");
    sudo cat $(sudo bash -c "echo error.log-????????") error.log
  ) | ~/scripts/tmp/nginx-error-to-combined.pl 
}

#-------------------------------------------------------------------------------

# Pretzel server log
function api_log()
{
  docker logs $DPID |& fgrep ' /api'
}


#-------------------------------------------------------------------------------
#-------------------------------------------------------------------------------


function goAccess()
{
  goaccess $lfC
}
function goAccessHtml()
{
  goaccess - $lfC --output html
}

#-------------------------------------------------------------------------------

# Reduce the request URL in Pretzel server API log output, to group
# by datasetId and otherwise by API command.
#
# Example usage :
# sudo apt install goaccess
# source $pretzel/resources/tools/goaccess_functions.bash
# Collate a history of the Pretzel API server logs, from : docker logs $composeName-api-1
# This list should be in time order, non-overlapping :
# logs=( $(ls -rtd */*) )
# echo ${logs[@]} | fmt -1
# cat  ${logs[@]} | fgrep -a HTTP/  | fgrep -a ' /api' | api_filter | goAccessHtml > ~/tmp/html/api_filter.html
# -a is required because the uploaded Dataset Metadata may contain Unicode.
function api_filter()
{
  perl -pe '
    s{("(?:GET|POST) )([^ ]+)( HTTP/1\.[01]")}{
        my ($m,$u,$v)=($1,$2,$3);

        if ($u =~ /(?:\?|&)datasetId=([^&]+)/) {
            $u = $1;
        } elsif ($u =~ /(\/api\/(clients|groups)\/)/) {
            $u = $1;
        } else {
            $u =~ s/\?.*//;
        }

        "$m$u$v"
    }e
  '

}

# Select the log file lines relating to : /api/datasets?filter%5Binclude%5D=blocks
# which indicates a new or refreshed Pretzel tab.
# Usage example : 
#   cat  ${logs[@]} | fgrep -a HTTP/  | api_filter_datasets | goAccessHtml > ~/tmp/html/api_datasets.html
function api_filter_datasets()
{
  # fgrep -a ' /api/datasets ' has to go after api_filter
  fgrep -a ' /api/datasets' | api_filter | fgrep -a ' /api/datasets '
}

# Select the log file lines relating to dataset upload.
# Usage example : 
#   cat  ${logs[@]} | fgrep -a HTTP/  | api_filter_upload | goAccessHtml > ~/tmp/html/api_upload.html
function api_filter_upload()
{
  fgrep -a -i ' /api/datasets' | api_filter | fgrep -a '/api/Datasets/upload'
}

#-------------------------------------------------------------------------------

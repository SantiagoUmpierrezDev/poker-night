using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public record SetTransferPaidRequest
(
    [Required] bool? Paid
);
